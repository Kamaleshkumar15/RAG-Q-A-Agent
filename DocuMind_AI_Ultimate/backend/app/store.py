import hashlib
import os
import sqlite3

from pathlib import Path
from functools import lru_cache
from threading import RLock

from dotenv import load_dotenv
from . import prepared


# ==================================================
# Application Configuration
# ==================================================

ROOT = Path(__file__).resolve().parents[1]

load_dotenv(ROOT / ".env")

DATA = Path(
    os.getenv(
        "DOCUMIND_DATA_DIR",
        str(ROOT / "data")
    )
)

DATA.mkdir(parents=True, exist_ok=True)

LOCK = RLock()


# ==================================================
# SQLite Database
# ==================================================

def db():

    conn = sqlite3.connect(
        DATA / "catalog.db",
        timeout=30
    )

    conn.row_factory = sqlite3.Row

    conn.execute("""
        CREATE TABLE IF NOT EXISTS documents (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            size INTEGER NOT NULL,
            chunks INTEGER NOT NULL,
            sha256 TEXT UNIQUE NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    """)

    prepared.schema(conn)

    return conn


# ==================================================
# Vector Database & Embedding Providers
# ==================================================

@lru_cache(maxsize=1)
def vectorstore():

    from langchain_chroma import Chroma

    provider = os.getenv(
        "EMBEDDING_PROVIDER",
        "ollama"
    ).lower()


    # ----------------------------------------------
    # Gemini Cloud Embeddings
    # ----------------------------------------------

    if provider == "gemini":

        from langchain_google_genai import (
            GoogleGenerativeAIEmbeddings
        )

        model = os.getenv(
            "GEMINI_EMBED_MODEL",
            "gemini-embedding-001"
        )

        api_key = os.getenv("GOOGLE_API_KEY")

        if not api_key:

            raise ValueError(
                "GOOGLE_API_KEY is not configured."
            )

        embeddings = GoogleGenerativeAIEmbeddings(
            model=model,
            google_api_key=api_key
        )


    # ----------------------------------------------
    # Hugging Face Local Embeddings
    # ----------------------------------------------

    elif provider == "huggingface":

        from langchain_huggingface import (
            HuggingFaceEmbeddings
        )

        model = os.getenv(
            "HF_EMBED_MODEL",
            "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
        )

        embeddings = HuggingFaceEmbeddings(
            model_name=model,

            model_kwargs={
                "device": "cpu"
            },

            encode_kwargs={
                "normalize_embeddings": True
            }
        )


    # ----------------------------------------------
    # Ollama Local Embeddings
    # ----------------------------------------------

    elif provider == "ollama":

        from langchain_ollama import OllamaEmbeddings

        model = os.getenv(
            "OLLAMA_EMBED_MODEL",
            "nomic-embed-text"
        )

        embeddings = OllamaEmbeddings(
            model=model,

            base_url=os.getenv(
                "OLLAMA_BASE_URL",
                "http://localhost:11434"
            )
        )

    else:

        raise ValueError(
            "Invalid EMBEDDING_PROVIDER. "
            "Use gemini, huggingface or ollama."
        )


    # ----------------------------------------------
    # Prevent Mixing Different Embedding Models
    # ----------------------------------------------

    signature = f"{provider}:{model}"

    marker = DATA / "embedding_model.txt"

    if marker.exists():

        if marker.read_text().strip() != signature:

            raise ValueError(
                "Embedding model changed. "
                "Use a new DOCUMIND_DATA_DIR "
                "and re-upload documents."
            )


    # ----------------------------------------------
    # Persistent ChromaDB
    # ----------------------------------------------

    store = Chroma(
        collection_name="documind",
        embedding_function=embeddings,
        persist_directory=str(DATA / "chroma")
    )

    marker.write_text(signature)

    return store


# ==================================================
# List Uploaded Documents
# ==================================================

def list_documents():

    with db() as conn:

        rows = conn.execute("""
            SELECT id, name, size, chunks, created_at
            FROM documents
            ORDER BY created_at DESC
        """)

        return [
            dict(row)
            for row in rows
        ]


# ==================================================
# Document Ingestion & Upload-Time Indexing
# ==================================================

def ingest(data, filename):

    from uuid import uuid4

    from langchain_core.documents import Document

    from langchain_text_splitters import (
        RecursiveCharacterTextSplitter
    )

    from .documents import extract


    digest = hashlib.sha256(data).hexdigest()

    with LOCK:


        # Check Duplicate Documents

        with db() as conn:

            existing = conn.execute(
                "SELECT 1 FROM documents WHERE sha256=?",
                (digest,)
            ).fetchone()

            if existing:

                raise ValueError(
                    "This document is already indexed."
                )


        # Extract Document Content

        parts = extract(data, filename)

        doc_id = uuid4().hex


        # Split Document Content

        splitter = RecursiveCharacterTextSplitter(
            chunk_size=900,
            chunk_overlap=150
        )

        chunks = splitter.split_documents([

            Document(
                page_content=value,

                metadata={
                    "document_id": doc_id,
                    "filename": filename,
                    "location": location
                }
            )

            for location, value in parts

        ])


        # Validate Chunks

        if not chunks:

            raise ValueError(
                "No readable text found in this document."
            )

        if len(chunks) > 5000:

            raise ValueError(
                "Too many chunks. "
                "Split your document into smaller files."
            )


        # Assign Chunk IDs

        for i, chunk in enumerate(chunks):

            chunk.metadata["chunk_id"] = (
                f"{doc_id}:{i}"
            )


        # Connect Vector Database

        store = vectorstore()

        ids = [
            chunk.metadata["chunk_id"]
            for chunk in chunks
        ]


        try:


            # Batch Embedding and Indexing

            for start in range(0, len(chunks), 100):

                store.add_documents(
                    chunks[start:start + 100],
                    ids=ids[start:start + 100]
                )


            # Insert Document Metadata

            with db() as conn:

                conn.execute(
                    """
                    INSERT INTO documents(
                        id,
                        name,
                        size,
                        chunks,
                        sha256
                    )
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (
                        doc_id,
                        filename,
                        len(data),
                        len(chunks),
                        digest
                    )
                )


                # Prepare Instant RAG BM25 Index

                prepared.write_index(
                    conn,
                    doc_id,
                    chunks
                )


        except Exception:

            # Roll Back Partial Vector Insertion

            try:

                store.delete(
                    where={
                        "document_id": doc_id
                    }
                )

            except Exception:

                pass

            raise


        return next(
            document
            for document in list_documents()
            if document["id"] == doc_id
        )


# ==================================================
# Delete Documents
# ==================================================

def remove(doc_id):

    with LOCK:

        with db() as conn:

            exists = conn.execute(
                "SELECT 1 FROM documents WHERE id=?",
                (doc_id,)
            ).fetchone()

            if not exists:

                return False


            # Remove Vector Embeddings

            vectorstore().delete(
                where={
                    "document_id": doc_id
                }
            )


            # Remove Prepared Keyword Index

            prepared.remove_index(
                conn,
                doc_id
            )


            # Delete Document Metadata

            conn.execute(
                "DELETE FROM documents WHERE id=?",
                (doc_id,)
            )


        return True


# ==================================================
# Dense Semantic Retrieval
# ==================================================

def retrieve(query, doc_ids, k):

    with LOCK:

        if not doc_ids:

            return []

        where = {
            "document_id": {
                "$in": doc_ids
            }
        }

        return vectorstore().similarity_search(
            query,
            k=k,
            filter=where
        )


# ==================================================
# Prepare Existing Documents
# ==================================================

def ensure_prepared(doc_ids):

    """
    Migrate existing Chroma documents into the
    Instant RAG index without recalculating embeddings.
    """

    from langchain_core.documents import Document

    with LOCK, db() as conn:

        present = {
            row[0]
            for row in conn.execute(
                "SELECT document_id FROM prepared_documents"
            )
        }

        existing = {
            row[0]
            for row in conn.execute(
                "SELECT id FROM documents"
            )
        }


        for doc_id in doc_ids:

            if doc_id in present or doc_id not in existing:

                continue


            stored = vectorstore().get(
                where={
                    "document_id": doc_id
                },

                include=[
                    "documents",
                    "metadatas"
                ]
            )


            chunks = []


            for chunk_id, text, meta in zip(

                stored.get("ids", []),

                stored.get("documents") or [],

                stored.get("metadatas") or []

            ):

                if text and meta:

                    chunks.append(

                        Document(
                            page_content=text,

                            metadata={
                                **meta,
                                "chunk_id": chunk_id
                            }
                        )
                    )


            if not chunks:

                raise RuntimeError(
                    "Existing document has no retrievable chunks. "
                    "Please re-upload it."
                )


            prepared.write_index(
                conn,
                doc_id,
                chunks
            )


# ==================================================
# Instant RAG — Prepared BM25 Retrieval
# ==================================================

def prepared_search(question, doc_ids, k=3):

    with LOCK:

        ensure_prepared(doc_ids)

        with db() as conn:

            return prepared.search(
                conn,
                question,
                doc_ids,
                k
            )


# ==================================================
# Document Preparation Status
# ==================================================

def preparation_status():

    with LOCK, db() as conn:

        count = conn.execute("""
            SELECT COUNT(*)
            FROM documents d
            JOIN prepared_documents p
                ON d.id = p.document_id
        """).fetchone()[0]

        total = conn.execute("""
            SELECT COUNT(*)
            FROM documents
        """).fetchone()[0]

        return {
            "prepared": count,
            "total": total
        }


# ==================================================
# Advanced RAG Document Overview
# ==================================================

def document_overview(doc_ids):

    """
    Retrieve one representative indexed passage
    per selected document, up to 12 documents.
    """

    from langchain_core.documents import Document

    with LOCK:

        ensure_prepared(doc_ids)

        with db() as conn:

            result = []


            for doc_id in doc_ids[:12]:

                row = conn.execute(
                    """
                    SELECT
                        chunk_id,
                        document_id,
                        filename,
                        location,
                        content
                    FROM prepared_fts
                    WHERE document_id=?
                    ORDER BY rowid
                    LIMIT 1
                    """,
                    (doc_id,)
                ).fetchone()


                if row:

                    result.append(

                        Document(

                            page_content=row["content"],

                            metadata={
                                key: row[key]

                                for key in (
                                    "chunk_id",
                                    "document_id",
                                    "filename",
                                    "location"
                                )
                            }
                        )
                    )


            return result