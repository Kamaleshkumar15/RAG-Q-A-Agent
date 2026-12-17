import logging
import json
import os
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from . import store
from .documents import ALLOWED


# ==========================================
# FastAPI Application
# ==========================================

app = FastAPI(
    title="DocuMind AI",
    version="6.0.0"
)


# ==========================================
# CORS Configuration (Local + Vercel)
# ==========================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://documind-ai-mu-five.vercel.app",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)

log = logging.getLogger(__name__)


# ==========================================
# Request Models
# ==========================================

class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=6000)


class ChatRequest(BaseModel):
    question: str = Field(
        min_length=1,
        max_length=4000
    )

    document_ids: list[str] | None = Field(
        default=None,
        max_length=100
    )

    history: list[Message] = Field(
        default_factory=list,
        max_length=12
    )

    mode: Literal[
        "instant",
        "quick",
        "fast",
        "extract",
        "agent",
        "advanced",
        "custom"
    ] = "instant"


# ==========================================
# Health Check API
# ==========================================

@app.get("/health", include_in_schema=False)
@app.get("/api/health")
def health():

    from custom_llm.inference import readiness

    return {
        "prepared": store.preparation_status(),
        "custom_model": readiness(),
        "status": "ok",
        "provider": os.getenv(
            "LLM_PROVIDER", "ollama"
        ),
        "model": (
            os.getenv(
                "GEMINI_MODEL",
                "gemini-3.5-flash-lite"
            )
            if os.getenv("LLM_PROVIDER") == "gemini"
            else os.getenv(
                "OLLAMA_CHAT_MODEL",
                "qwen2.5:3b"
            )
        ),
        "embedding": os.getenv(
            "EMBEDDING_PROVIDER", "ollama"
        )
    }


# ==========================================
# List Documents API
# ==========================================

@app.get("/api/documents")
def documents():

    return store.list_documents()


# ==========================================
# Document Upload API
# ==========================================

@app.post("/api/documents", status_code=201)
def upload(file: UploadFile = File(...)):

    try:

        filename = Path(
            (file.filename or "").replace("\\", "/")
        ).name[:200]

        if Path(filename).suffix.lower() not in ALLOWED:

            raise HTTPException(
                status_code=400,
                detail="Upload a PDF, DOCX, TXT or CSV file."
            )

        max_bytes = (
            int(os.getenv("MAX_UPLOAD_MB", "20"))
            * 1024
            * 1024
        )

        data = file.file.read(max_bytes + 1)

        if not data or len(data) > max_bytes:

            raise HTTPException(
                status_code=400,
                detail="File is empty or exceeds the upload limit."
            )

        result = store.ingest(data, filename)

        from .fast_rag import clear_cache

        clear_cache()

        return result

    except HTTPException:

        raise

    except (ValueError, UnicodeError) as exc:

        raise HTTPException(
            status_code=400,
            detail=str(exc)
        ) from exc

    except Exception as exc:

        log.exception("Indexing failed")

        raise HTTPException(
            status_code=503,
            detail=(
                "Document indexing failed. "
                "Check document validity, embedding provider "
                "and backend logs."
            )
        ) from exc

    finally:

        file.file.close()


# ==========================================
# Delete Document API
# ==========================================

@app.delete("/api/documents/{doc_id}")
def delete(doc_id: str):

    try:

        deleted = store.remove(doc_id)

    except Exception as exc:

        log.exception("Deletion failed")

        raise HTTPException(
            status_code=503,
            detail="Could not delete document. Check vector storage."
        ) from exc

    if not deleted:

        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    from .fast_rag import clear_cache

    clear_cache()

    return {
        "deleted": True
    }


# ==========================================
# Prepare RAG Request
# ==========================================

def prepare(request):

    question = request.question.strip()

    if not question:

        raise HTTPException(
            status_code=400,
            detail="Enter a question."
        )

    all_ids = {
        document["id"]
        for document in store.list_documents()
    }

    selected = list(
        dict.fromkeys(
            request.document_ids
            if request.document_ids is not None
            else sorted(all_ids)
        )
    )

    if not selected or not set(selected).issubset(all_ids):

        raise HTTPException(
            status_code=400,
            detail="Select at least one indexed document."
        )

    history = [
        message.model_dump()
        for message in request.history
    ]

    return (
        question,
        selected,
        history,
        request.mode
    )


# ==========================================
# Normal Chat API
# ==========================================

@app.post("/api/chat")
def chat(request: ChatRequest):

    from .fast_rag import events

    args = prepare(request)

    try:

        for event in events(*args):

            if event["type"] == "done":

                return event["result"]

    except Exception as exc:

        log.exception("RAG failed")

        raise HTTPException(
            status_code=503,
            detail=(
                "RAG could not answer. "
                "Check AI model availability and server logs."
            )
        ) from exc

    raise HTTPException(
        status_code=503,
        detail="No answer received."
    )


# ==========================================
# Real-Time Streaming Chat API
# ==========================================

@app.post("/api/chat/stream")
def stream_chat(request: ChatRequest):

    from .fast_rag import events

    args = prepare(request)

    def stream():

        try:

            for event in events(*args):

                yield json.dumps(
                    event,
                    ensure_ascii=False
                ) + "\n"

        except Exception:

            log.exception("RAG stream failed")

            yield json.dumps({
                "type": "error",
                "message": (
                    "Could not complete the answer. "
                    "Check the AI provider and backend logs."
                )
            }) + "\n"

    return StreamingResponse(
        stream(),
        media_type="application/x-ndjson",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no"
        }
    )


# ==========================================
# AI Model Warm-up API
# ==========================================

@app.post("/api/warmup")
def warmup():

    from .fast_rag import warmup as model_warmup

    try:

        model_warmup()

        return {
            "status": "ready"
        }

    except Exception as exc:

        log.exception("Warmup failed")

        raise HTTPException(
            status_code=503,
            detail=(
                "Model warm-up failed. "
                "Check your AI provider and model name."
            )
        ) from exc


# ==========================================
# Existing Document Preparation API
# ==========================================

@app.post("/api/prepare")
def prepare_existing():

    try:

        document_ids = [
            document["id"]
            for document in store.list_documents()
        ]

        store.ensure_prepared(document_ids)

        return store.preparation_status()

    except Exception as exc:

        log.exception("Preparation failed")

        raise HTTPException(
            status_code=503,
            detail=(
                "Could not prepare existing documents. "
                "Check ChromaDB or re-upload the affected files."
            )
        ) from exc