# DocuMind AI Ultimate - RAG Q&A Agent

## [Launch Live Application](https://rag-q-a-agent.onrender.com/)

**Live demo:** https://rag-q-a-agent.onrender.com/

[API Documentation](https://rag-q-a-agent.onrender.com/docs) | [GitHub Repository](https://github.com/Kamaleshkumar15/RAG-Q-A-Agent)

DocuMind AI Ultimate is a document question-answering application powered by Retrieval-Augmented Generation (RAG), LangChain v1, LangGraph, FastAPI, and React. Upload documents, find relevant information, and receive source-backed answers through a single workspace.

> The live demo is hosted on Render. It may take a moment to start after inactivity. Please use non-sensitive sample documents only.

## Contents

- [Features](#features)
- [RAG Modes](#rag-modes)
- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Local Installation](#local-installation)
- [Gemini Cloud Configuration](#gemini-cloud-configuration)
- [Custom PyTorch Model](#custom-pytorch-model)
- [Deployment](#deployment)
- [API Endpoints](#api-endpoints)
- [Testing](#testing)
- [Limitations and Future Improvements](#limitations-and-future-improvements)

## Features

- Document upload and extraction from PDF, DOCX, TXT, and CSV files.
- Upload-time text chunking, embedding generation, and keyword indexing.
- Duplicate document detection and multi-document selection.
- Instant source excerpts and single-call, streamed AI answers.
- Dense vector retrieval using ChromaDB.
- BM25 keyword retrieval using SQLite FTS5.
- Advanced multi-query and hybrid retrieval with reciprocal rank fusion.
- Optional neural reranking and LangGraph-based corrective reasoning.
- Citation ID checks, grounding evaluation, and source inspection.
- Response caching and latency information.
- Gemini cloud integration, optional local Ollama and Hugging Face embeddings.
- Experimental, from-scratch PyTorch Transformer with training code and checkpoint.
- Responsive React workspace with conversation history and theme controls.

## RAG Modes

| Mode | Description |
| --- | --- |
| Instant RAG | Uses the prepared keyword index to return relevant source passages without an LLM generation call. |
| Quick RAG | Performs dense semantic retrieval and one streamed model request. |
| Fast AI | Uses keyword-first retrieval with a semantic fallback and streams a generated answer. |
| Excerpts | Returns matching document passages without generating an answer. |
| Advanced RAG | Includes multi-query rewriting, hybrid retrieval, rank fusion, optional neural reranking, grounding evaluation, and corrective retrieval. |
| Custom LLM | Uses the experimental local PyTorch model with source-span validation and an extractive fallback. |

Quick and Fast modes stream generated tokens. Advanced RAG streams progress and returns the final evaluated answer after reasoning. Its additional model calls may increase response time.

## System Architecture

The following workflow uses plain text so it renders directly on GitHub without requiring Mermaid or any external diagram service.

```text
                          User
                            |
                            v
                  React + Vite Frontend
                            |
                            v
                     FastAPI Backend
                            |
             +--------------+--------------+
             |                             |
             v                             v
       Document Upload               User Question
             |                             |
       Extract and Chunk                RAG Mode
             |                             |
     +-------+--------+                    |
     |                |                    |
     v                v                    v
  Embeddings     SQLite FTS5       Retrieve Evidence
     |              BM25             /          \
     v                |             /            \
  ChromaDB -----------+------------+        Response Cache
                                          |
                                          v
                                 LangChain / LangGraph
                                          |
                                          v
                              Gemini / Ollama / Custom LLM
                                          |
                                          v
                              Answer + Source References
```

1. Documents are processed and indexed when uploaded.
2. Each question searches the selected documents using the chosen retrieval mode.
3. Relevant passages are selected and, depending on the mode, passed to a model.
4. The result includes source references where available.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, JavaScript, Tailwind CSS |
| Backend | Python 3.11, FastAPI, Uvicorn |
| AI framework | LangChain v1 |
| Agent orchestration | LangGraph |
| Cloud LLM | Google Gemini |
| Local LLM | Ollama |
| Embeddings | Gemini, Ollama, Hugging Face |
| Vector database | ChromaDB |
| Keyword indexing | SQLite FTS5 and BM25 |
| Document processing | PyPDF, python-docx |
| Custom AI model | PyTorch decoder-only Transformer |
| Hosting | Render, optional Vercel frontend |
| Version control | Git and GitHub |

## Project Structure

```text
RAG-Q-A-Agent/
  README.md
  DocuMind_AI_Ultimate/
    backend/
      app/
        main.py
        store.py
        documents.py
        prepared.py
        fast_rag.py
        advanced_agent.py
        advanced_retrieval.py
      custom_llm/
      models/
      frontend_dist/
      tests/
      .env.example
      requirements.txt
      requirements-gemini.txt
      requirements-custom.txt
      requirements-ultimate.txt
      serve.py
    frontend/
      src/
      package.json
    sample/
```

## Local Installation

### 1. Prerequisites

- Python 3.11
- Git
- Ollama, if using local LLM generation and embeddings

### 2. Clone and set up the backend

Open PowerShell:

```powershell
git clone https://github.com/Kamaleshkumar15/RAG-Q-A-Agent.git
cd RAG-Q-A-Agent/DocuMind_AI_Ultimate/backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

### 3. Prepare the local Ollama models

With Ollama running, execute:

```powershell
ollama pull qwen2.5:3b
ollama pull nomic-embed-text
```

The local provider configuration in the backend .env file should include:

```env
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_CHAT_MODEL=qwen2.5:3b
EMBEDDING_PROVIDER=ollama
OLLAMA_EMBED_MODEL=nomic-embed-text
RERANKER_ENABLED=false
```

### 4. Start the application

```powershell
.\.venv\Scripts\python.exe -m uvicorn serve:app --host 127.0.0.1 --port 8000
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000).

The backend serves the included production frontend. Node.js and Vite are not required for this combined local deployment.

## Gemini Cloud Configuration

To use cloud-based generation and embeddings instead of local Ollama, install the Gemini integration from the backend directory:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-gemini.txt
```

Configure your backend .env file or hosting environment variables:

```env
LLM_PROVIDER=gemini
GOOGLE_API_KEY=YOUR_API_KEY
GEMINI_MODEL=gemini-3.5-flash-lite
EMBEDDING_PROVIDER=gemini
GEMINI_EMBED_MODEL=gemini-embedding-001
MAX_UPLOAD_MB=10
TOP_K=4
FAST_TOP_K=3
FAST_MAX_TOKENS=256
CANDIDATE_K=8
RERANKER_ENABLED=false
```

Create an API key in [Google AI Studio](https://aistudio.google.com/apikey). Use model IDs that are available to your Google account. If changing embedding models, configure a new DOCUMIND_DATA_DIR and re-upload your documents.

Never commit API keys, .env files, personal documents, or local databases to GitHub. Cloud processing sends document content and questions to the provider.

## Custom PyTorch Model

The repository includes an experimental decoder-only Transformer, custom byte tokenizer, training and evaluation scripts, and trained-from-scratch checkpoint.

To install the optional local PyTorch dependencies, run the following in the backend directory:

```powershell
.\.venv\Scripts\python.exe -m pip install torch --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -r requirements-custom.txt
.\.venv\Scripts\python.exe -m custom_llm.evaluate
```

The bundled educational model has 148,992 trainable parameters and was trained on synthetic QA examples. It is not a general-purpose production LLM. It achieved 36 correct exact-string answers on a separate 100-example synthetic test. This score is not a measure of accuracy on arbitrary documents.

To train a new checkpoint without overwriting the supplied one:

```powershell
.\.venv\Scripts\python.exe -m custom_llm.train --preset tiny --steps 1000 --examples 4000 --device cpu --output models/my_tiny.pt
```

Set CUSTOM_LLM_PATH=models/my_tiny.pt to use it, then restart the server.

## Deployment

### Render - live full-stack demo

**Live application:** [https://rag-q-a-agent.onrender.com/](https://rag-q-a-agent.onrender.com/)

| Render setting | Value |
| --- | --- |
| Runtime | Python 3 |
| Branch | main |
| Root directory | `DocuMind_AI_Ultimate/backend` |
| Build command | `pip install -r requirements-gemini.txt` |
| Start command | `python -m uvicorn serve:app --host 0.0.0.0 --port $PORT` |

Set the Gemini environment variables listed above in Render. For a temporary demo environment, use DOCUMIND_DATA_DIR=/tmp/documind_gemini. A persistent datastore is required to keep documents across restarts.

### Optional separate Vercel frontend

| Vercel setting | Value |
| --- | --- |
| Framework | Vite |
| Root directory | `DocuMind_AI_Ultimate/frontend` |
| Install command | `npm install` |
| Build command | `npm run build` |
| Output directory | `dist` |

Configure the Vercel production environment variable:

```env
VITE_API_URL=https://rag-q-a-agent.onrender.com
```

Add the exact Vercel production origin to the FastAPI CORS allowlist in backend/app/main.py. Redeploy Render after a backend change and redeploy Vercel after frontend environment changes. Separate Vercel hosting is optional; the recommended live demo uses the working combined Render service.

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Application configuration and readiness |
| GET | `/api/documents` | List indexed documents |
| POST | `/api/documents` | Upload and index a document |
| DELETE | `/api/documents/{doc_id}` | Delete a document |
| POST | `/api/chat` | Retrieve or generate an answer |
| POST | `/api/chat/stream` | Stream status and answer events |
| POST | `/api/warmup` | Warm up the configured model |
| POST | `/api/prepare` | Prepare existing document indexes |

[Swagger UI](https://rag-q-a-agent.onrender.com/docs) | [Backend Health](https://rag-q-a-agent.onrender.com/api/health)

## Testing

From the backend folder, after installing the full optional dependencies:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-ultimate.txt
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
.\.venv\Scripts\python.exe -m tests.benchmark_prepared
.\.venv\Scripts\python.exe -m tests.benchmark_hybrid
```

The original Ultimate build passed 49 backend tests and two frontend streaming parser tests in the build environment. Later cloud deployment changes were not part of that test run. The included benchmarks measure retrieval mechanics on synthetic data and do not guarantee end-to-end response latency or real-world answer accuracy.

## Limitations and Future Improvements

- The free Render instance may experience cold starts and lose locally stored documents after restarts.
- Do not upload personal or confidential documents. Authentication and per-user document isolation are not yet implemented.
- Gemini API access is subject to usage limits and possible charges.
- The lightweight cloud deployment does not include PyTorch inference or pretrained neural reranking by default.
- Source references and grounding evaluation do not guarantee factual correctness.
- Future improvements: user authentication, persistent storage, request rate limiting, real-world RAG evaluation, and deployment monitoring.

---

**Project:** DocuMind AI Ultimate - RAG Q&A Agent

**Developed by:** [Kamaleshkumar S](https://github.com/Kamaleshkumar15)

**[Launch the Live Application](https://rag-q-a-agent.onrender.com/)**
