import hashlib
import os
import sqlite3
from pathlib import Path
from functools import lru_cache
from threading import RLock
from dotenv import load_dotenv
from . import prepared

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
DATA = Path(os.getenv("DOCUMIND_DATA_DIR", str(ROOT / "data")))
DATA.mkdir(parents=True, exist_ok=True)
LOCK = RLock()

def db():
    conn = sqlite3.connect(DATA / "catalog.db", timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("""CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, size INTEGER NOT NULL,
        chunks INTEGER NOT NULL, sha256 TEXT UNIQUE NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )""")
    prepared.schema(conn)
    return conn

@lru_cache(maxsize=1)
def vectorstore():
    from langchain_chroma import Chroma
    provider = os.getenv("EMBEDDING_PROVIDER", "ollama").lower()
    if provider == "huggingface":
        from langchain_huggingface import HuggingFaceEmbeddings
        model = os.getenv("HF_EMBED_MODEL", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
        embeddings = HuggingFaceEmbeddings(model_name=model, model_kwargs={"device": "cpu"}, encode_kwargs={"normalize_embeddings": True})
    elif provider == "ollama":
        from langchain_ollama import OllamaEmbeddings
        model = os.getenv("OLLAMA_EMBED_MODEL", "nomic-embed-text")
        embeddings = OllamaEmbeddings(model=model, base_url=os.getenv("OLLAMA_BASE_URL", "http://localhost:11434"))
    else:
        raise ValueError("Invalid EMBEDDING_PROVIDER.")
    # Refuse mixing incompatible vector spaces, even if dimensions match.
    signature = f"{provider}:{model}"
    marker = DATA / "embedding_model.txt"
    if marker.exists() and marker.read_text() != signature:
        raise ValueError("Embedding model changed. Use a new DOCUMIND_DATA_DIR and re-upload documents.")
    store = Chroma(collection_name="documind", embedding_function=embeddings, persist_directory=str(DATA / "chroma"))
    marker.write_text(signature)
    return store

def list_documents():
    with db() as conn:
        return [dict(row) for row in conn.execute("SELECT id,name,size,chunks,created_at FROM documents ORDER BY created_at DESC")]

def ingest(data, filename):
    from uuid import uuid4
    from langchain_core.documents import Document
    from langchain_text_splitters import RecursiveCharacterTextSplitter
    from .documents import extract
    digest = hashlib.sha256(data).hexdigest()
    with LOCK:
        with db() as conn:
            if conn.execute("SELECT 1 FROM documents WHERE sha256=?", (digest,)).fetchone():
                raise ValueError("This document is already indexed.")
        parts = extract(data, filename)
        doc_id = uuid4().hex
        splitter = RecursiveCharacterTextSplitter(chunk_size=900, chunk_overlap=150)
        chunks = splitter.split_documents([
            Document(page_content=value, metadata={"document_id": doc_id, "filename": filename, "location": location})
            for location, value in parts
        ])
        if len(chunks) > 5000:
            raise ValueError("Too many chunks; split your document into smaller files.")
        for i, chunk in enumerate(chunks):
            chunk.metadata["chunk_id"] = f"{doc_id}:{i}"
        store = vectorstore()
        ids = [chunk.metadata["chunk_id"] for chunk in chunks]
        try:
            for start in range(0, len(chunks), 100):
                store.add_documents(chunks[start:start+100], ids=ids[start:start+100])
            with db() as conn:
                conn.execute("INSERT INTO documents(id,name,size,chunks,sha256) VALUES(?,?,?,?,?)", (doc_id, filename, len(data), len(chunks), digest))
                prepared.write_index(conn,doc_id,chunks)
        except Exception:
            try:
                store.delete(where={"document_id": doc_id})
            except Exception:
                pass
            raise
        return next(d for d in list_documents() if d["id"] == doc_id)

def remove(doc_id):
    with LOCK:
        with db() as conn:
            if not conn.execute("SELECT 1 FROM documents WHERE id=?", (doc_id,)).fetchone():
                return False
            vectorstore().delete(where={"document_id": doc_id})
            prepared.remove_index(conn,doc_id)
            conn.execute("DELETE FROM documents WHERE id=?", (doc_id,))
        return True

def retrieve(query, doc_ids, k):
    with LOCK:
        if not doc_ids:
            return []
        where = {"document_id": {"$in": doc_ids}}
        return vectorstore().similarity_search(query, k=k, filter=where)


def ensure_prepared(doc_ids):
    """Migrate original Chroma documents once without recomputing embeddings."""
    from langchain_core.documents import Document
    with LOCK, db() as conn:
        present={row[0] for row in conn.execute("SELECT document_id FROM prepared_documents")}
        existing={row[0] for row in conn.execute("SELECT id FROM documents")}
        for doc_id in doc_ids:
            if doc_id in present or doc_id not in existing:continue
            stored=vectorstore().get(where={"document_id":doc_id},include=["documents","metadatas"])
            chunks=[]
            for chunk_id,text,meta in zip(stored.get("ids",[]),stored.get("documents") or [],stored.get("metadatas") or []):
                if text and meta:
                    chunks.append(Document(page_content=text,metadata={**meta,"chunk_id":chunk_id}))
            if not chunks:raise RuntimeError("Existing document has no retrievable chunks; please re-upload it.")
            prepared.write_index(conn,doc_id,chunks)

def prepared_search(question,doc_ids,k=3):
    with LOCK:
        ensure_prepared(doc_ids)
        with db() as conn:
            return prepared.search(conn,question,doc_ids,k)

def preparation_status():
    with LOCK,db() as conn:
        count=conn.execute("SELECT COUNT(*) FROM documents d JOIN prepared_documents p ON d.id=p.document_id").fetchone()[0]
        total=conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
        return {"prepared":count,"total":total}


def document_overview(doc_ids):
    """One representative indexed passage per selected document (not full coverage)."""
    from langchain_core.documents import Document
    with LOCK:
        ensure_prepared(doc_ids)
        with db() as conn:
            result=[]
            for doc_id in doc_ids[:12]:
                row=conn.execute("SELECT chunk_id,document_id,filename,location,content FROM prepared_fts WHERE document_id=? ORDER BY rowid LIMIT 1",(doc_id,)).fetchone()
                if row:
                    result.append(Document(page_content=row["content"],metadata={k:row[k] for k in ("chunk_id","document_id","filename","location")}))
            return result
