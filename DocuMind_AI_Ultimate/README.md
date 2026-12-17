# DocuMind AI Ultimate
**Document Q&A agent · LangChain v1 · LangGraph · PyTorch · FastAPI · React**

Complete standalone upgrade of DocuMind Complete and DocuMind Advanced. The React production build is included; one Python process serves the API and web UI. No Node.js, npm, Rollup or Vite is required to run it.

## Windows 10/11 — run in VS Code

1. Extract the ZIP once. Open the folder **DocuMind_AI_Ultimate** in VS Code (the folder containing this README, backend and frontend). Open a new PowerShell terminal there.
2. Install Python 3.11 and Ollama if they are not installed. Run the following from the project root:

```powershell
.\SETUP_WINDOWS.ps1
```

This installs the backend, CPU PyTorch, optional Hugging Face embeddings and cross-encoder, and Gemini connector. If you only need Instant/Quick/Fast initially, use `.\SETUP_WINDOWS.ps1 -CoreOnly`.

If scripts are not permitted, use these individual commands **from the project root** instead (do not disable security controls):

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip install torch --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -r requirements-ultimate.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

3. Ensure Ollama is running. In a separate terminal, run these commands if the models are missing. Existing downloads are reused.

```powershell
ollama list
ollama pull qwen2.5:3b
ollama pull nomic-embed-text
```

4. In the backend terminal, start the **combined** server:

```powershell
.\.venv\Scripts\python.exe -m uvicorn serve:app --host 127.0.0.1 --port 8000
```

Alternatively, double-click START_WINDOWS.bat in the project root. Open **http://127.0.0.1:8000**. API documentation: http://127.0.0.1:8000/docs. Health: http://127.0.0.1:8000/health. Keep the server terminal running. Stop with Ctrl+C.

If your prompt already ends in backend, do not run cd backend again. If you previously received AppControl blocks for pip.exe or native Rollup, use the Python module commands above and the prebuilt UI. If your administrator's policy blocks Python or native Torch/Chroma libraries, use only approved installations or contact your administrator; this project does not change application control.

## How to use
- Upload sample/employee_handbook.txt (or your own PDF, DOCX, TXT, CSV).
- Upload parses and chunks text, embeds once in persistent Chroma, and creates SQLite FTS5 BM25 index in the same catalog transaction. Wait for upload success.
- Select one or more documents. Ask "How many annual leave days?" or "What is the training allowance?"
- Default Instant mode returns relevant exact passages with source links, no generation and no query embedding for fully indexed docs. Change mode for synthesis.
- Select Advanced for comparisons or complex questions. Expand retrieval and reasoning details to see queries, hits, reranking status and grounding status.
- Click citations to inspect original passage and location. Use Warm up model before first generated answer.
- Repeat the same question for an eligible cache hit. Deleting or uploading clears the cache. New conversation clears browser chat.

## Modes

| Mode | Retrieval | Generation and verification |
|---|---|---|
| Instant | Prepared SQLite FTS5 BM25, sentence ranking | Exact source sentences; no LLM |
| Quick | Dense Chroma similarity search | One streaming model call, citation ID check |
| Fast AI | Strong keyword match first; dense fallback | One streaming model call, citation ID check |
| Advanced | LLM multi-query rewrite (up to 4), dense + BM25, reciprocal rank fusion, optional neural cross-encoder | LangChain v1 tool-calling agent (bounded), LangGraph judge, corrective retrieval + one repair, and abstention |
| Custom LLM | Dense retrieval | Own PyTorch Transformer, strict source-span validation, exact excerpt fallback |
| Semantic excerpts | Dense retrieval | Original passages, no answer generation |

Instant is fastest, not a generative model. Quick/Fast stream tokens over NDJSON. Advanced streams workflow status, then the **final validated answer** as one text event (drafts are not exposed). Citation checks establish only IDs; an LLM grounding judge can also be wrong. Advanced abstains for unsupported or unparseable verification. Complex summarization/comparison is limited to retrieved excerpts; overview includes representative passages, not entire documents.

## Architecture
```mermaid
flowchart TD
    U[React upload] --> P[Parse and split once]
    P --> C[Persistent Chroma embeddings]
    P --> F[SQLite catalog + FTS5 BM25]
    Q[Question + selected documents] --> K{Mode / cache}
    K -->|Instant| F
    K -->|Quick| C
    K -->|Fast| H[Keyword or dense]
    K -->|Advanced| R[LangGraph query rewrite]
    R --> B[Multi-query dense + BM25]
    B --> N[RRF + optional neural rerank]
    N --> A[LangChain v1 agent + search tool]
    A --> J[Grounding and citation judge]
    J -->|Unsupported once| E[Corrective search + revise]
    E --> J
    J -->|Supported or abstain| O[Final sources and result]
    K -->|Custom| T[TinyGPT + span check]
    C --> T
```

## Configuration
Edit backend/.env (created from .env.example). Default Ollama generator qwen2.5:3b and embedding nomic-embed-text. Keep-alive is 30m. TOP_K/CANDIDATE_K control Advanced context and candidates; FAST_TOP_K/FAST_MAX_TOKENS control Quick/Fast. RERANKER_ENABLED=true loads the configured multilingual cross-encoder on first Advanced request (download may be slow; offline or unavailable models degrade to rank fusion with a visible warning). Set false if you prefer faster Advanced retrieval. Neural reranking is not a requirement for Instant.

Optional Hugging Face local embeddings: EMBEDDING_PROVIDER=huggingface, HF_EMBED_MODEL as configured. Changing embedding model requires new DOCUMIND_DATA_DIR and re-upload. Optional Gemini: LLM_PROVIDER=gemini and GOOGLE_API_KEY set privately. This sends retrieved passages and questions to Google for generation/evaluation. Do not put keys in Git. Ollama keeps generation local, although initial model downloads require internet. No OCR; scanned PDFs require external OCR first. Local single-user tool, no authentication; never bind to a public address without adding security.

## Custom Transformer — built from scratch
The included **trained weights** in backend/models/documind_tiny.pt are a 148,992-parameter decoder-only Transformer with byte tokenizer, learned positions, causal multihead attention, feed-forward layers, residuals, layer norm, and KV-cached generation. No pretrained weights were used. This is an educational small language model, not a general-purpose production LLM.

Included synthetic training: 3,000 supervised steps, 36/100 exact-match on a separate synthetic test seed, 18/100 exact-source matches. Exact source match is not proof of answering the question correctly. English synthetic data; multilingual tokenization does not imply multilingual reasoning. When the answer cannot be validated as an exact span with a valid citation, Custom mode shows excerpts instead. It still uses the selected embedding provider for retrieval.

Run these from backend using the environment's Python:
```powershell
.\.venv\Scripts\python.exe -m custom_llm.evaluate
.\.venv\Scripts\python.exe -m custom_llm.train --preset tiny --steps 1000 --examples 4000 --device cpu --output models/my_tiny.pt
```
Set CUSTOM_LLM_PATH=models/my_tiny.pt to switch to your new checkpoint and restart. To train further from the supplied weights use --resume models/documind_tiny.pt. Optional --qa-jsonl custom_llm/example_qa.jsonl and --pretrain-dir path/to/text --pretrain-steps 500. Review MODEL_CARD.md for training details and evaluation.json for the per-example records. Train on text you have rights to use.

## Tests and benchmark
From backend:
```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
.\.venv\Scripts\python.exe -m tests.benchmark_prepared
```
Tests exercise actual Chroma with deterministic fake embeddings, SQLite, upload and deletion, API responses, caching, streaming, LangGraph correction, agent tool calls, reranker invocation/fallback with doubles, custom model inference and training loss, and prebuilt asset serving. Run python -m tests.benchmark_hybrid for the second benchmark. For benchmark details see TEST_REPORT.md. Test suite requires the full Python dependencies including Torch. Live Ollama/Gemini, actual pretrained neural reranker weights, and Windows execution are not verified in this build environment.

## Web UI
- Compact collapsible sidebar: conversation search, pinned and recent chats with rename/pin/delete menus, compact document list, settings and a small system health indicator. On phones it becomes a drawer.
- Top bar: sidebar toggle, conversation title, RAG mode selector with descriptions, knowledge base popover, theme switch and a more-actions menu (new, rename, export, documents, shortcuts, settings).
- Welcome screen: Bento prompt suggestions. If no document is selected, choosing a suggestion opens the file picker, stores the suggestion and runs it after a successful upload.
- Composer: auto-resizing input, attach button, source selector with document chips, prompt library, voice input when the browser supports it, send and stop buttons. Enter sends, Shift+Enter adds a line, Ctrl+K opens the command palette and `/` focuses the input.
- Answers: Markdown, GFM tables, KaTeX math, code blocks with simple highlighting and copy, clickable [S#] citations, source preview drawer with passage highlight and prev/next navigation, copy, regenerate, edit last question, local thumbs feedback, follow-up chips and a processing timeline built only from real backend `status` events. Advanced trace metrics appear only when returned by the backend.
- Document drawer: drag-and-drop upload, upload progress, failed upload retry, search, type collections (PDF, DOCX, TXT, CSV), select all, metadata preview and delete.
- Settings drawer: General (theme, reduce motion, collapse sidebar), AI Models (provider/model/embedding, warm-up, custom checkpoint), RAG (default mode and descriptions), Knowledge (document and index statistics), System (connection, API health, raw diagnostics). Top-K, reranking and grounding options stay in backend/.env because the backend does not expose a settings API.
- Command palette (Ctrl+K): new chat, upload, select documents, open knowledge base, export, theme, settings, shortcuts, RAG modes and conversations.
- Colors follow one token set for white and black themes. Reduced-motion preferences and an in-app Reduce motion switch turn off animations.
- Not supported by the backend, so not added to the UI: document rename, server-side collections, full document text preview, persisted feedback and server-side settings changes.

## Frontend source (optional developer rebuild)
The standard runtime does NOT require this. For source modifications on an approved Node installation, cd frontend; npm ci; npm run build; node --test tests/*.test.js. Replace backend/frontend_dist with frontend/dist, then restart the server. The API is same-origin in production. Frontend packages include remark-gfm, remark-math, rehype-katex and katex for tables and math; the markdown chat view is a lazy chunk so the first screen loads less JavaScript.

## API
GET /api/health, GET /api/documents, POST /api/documents (multipart file), DELETE /api/documents/{id}, POST /api/chat, POST /api/chat/stream, POST /api/warmup, POST /api/prepare.
Chat JSON: {"question":"How many annual leave days?","document_ids":["id"],"history":[],"mode":"instant"}.
Response contains answer, sources (label, filename, location, excerpt), timing, cache status. Advanced also has verification and trace. Stream NDJSON emits status, token, done or error objects; done contains the authoritative answer, including citation sanitization.

## Data and performance
Local single-server cache is bounded (128 results, 30-minute TTL); no cache for custom model; advanced caches supported cited answers only. Existing data can be migrated with /api/prepare; use an empty data folder when changing embeddings. Upload-time indexing shifts the work before questions; upload speed depends on file and embedding model. Instant search is near-instant on small indexes but no laptop-specific guarantee. Advanced may take many seconds, especially with local CPU models, and is optional. Cache entries are process-local. The UI keeps chat history in localStorage until cleared.

## Source layout
backend/app — FastAPI, ingestion, prepared index, fast RAG, advanced graph, reranker
backend/custom_llm — model, tokenizer, dataset, train, evaluate, inference
backend/models — checkpoint, model card, evaluation
backend/frontend_dist — ready-to-serve production React
frontend/src — React source; frontend/tests — stream parser tests
backend/tests — integration tests and benchmark
sample — sample handbook
