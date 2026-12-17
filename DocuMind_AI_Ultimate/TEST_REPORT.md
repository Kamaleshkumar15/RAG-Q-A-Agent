# Verification report — DocuMind AI Ultimate

Verified in the Linux build environment, Python 3.12.16, LangChain 1.7.0, LangGraph 1.3.4, LangChain Chroma 1.2.0, ChromaDB 1.5.9, FastAPI 0.141.1, PyTorch 2.16.0+cpu.

## Executed successfully

- Backend unittest discovery: **49 tests passed**, zero failures or skips.
- React production build: successful, compiled JS/CSS served from backend/frontend_dist.
- Frontend NDJSON parser: **2 tests passed**, including UTF-8/fragmented lines and incomplete-stream detection.
- Actual HTTP server: Uvicorn started; GET /, /health, /docs, /api/documents all returned HTTP 200. TestClient fetched referenced static assets.
- Actual Chroma vector storage using deterministic fake embeddings, SQLite FTS5, upload-time indexing, duplicate and scope handling, deletion, and instant-mode no query embedding/no generation checks.
- Real LangGraph execution with deterministic fake chat model: rewrite, hybrid retrieval, tool calling, repair of invalid citations, unsupported/invalid-judge abstention, API stage events, final result, and cache reuse.
- Neural reranker invocation and fallback tested using a test double, not pretrained weights.
- Custom model: checkpoint loaded and executed via API; causal attention and KV cache equivalence, gradients, byte tokenizer, source span validator, and excerpt fallback tested. Actual training CLI ran 2 CPU steps on 32 synthetic examples, writing a temporary checkpoint (not substituted for included weights).
- Bundled checkpoint evaluation rerun: 36/100 exact-string correct (including abstentions), 18/100 exact-source match, held-out synthetic seed 91842. Results preserved in models/evaluation_verified.json.

## Retrieval benchmarks (not end-to-end model latency)

| Benchmark | Corpus | Queries | Median | P95 |
|---|---:|---:|---:|---:|
| Prepared FTS5 + sentence selection | 1000 synthetic chunks | 100 | 1.397 ms | 1.708 ms |
| Dense Chroma mechanics | 125 synthetic chunks | 30 | 2.379 ms | 3.358 ms |
| Three-query hybrid dense + BM25 + RRF | 125 synthetic chunks | 30 | 11.522 ms | 17.970 ms |

The hybrid and dense benchmark uses deterministic fake embedding vectors and no neural reranker or LLM. Upload indexing of the 125-chunk synthetic corpus took 99.64 ms with fake embeddings. The prepared benchmark measures local index search and snippet selection only. These are environment-specific measurements, not guaranteed Windows laptop speeds or real embedding accuracy.

## Not verified
- Windows PowerShell/Batch execution or application-control compatibility on user's device.
- Live Ollama Qwen and nomic embedding calls (Ollama was not installed in the test environment), Gemini API, Hugging Face embedding weights or actual neural reranker downloads/inference.
- Browser visual end-to-end interaction and real-world document accuracy at scale; static delivery and parser/API contracts were tested.
- No guarantee that the model-based judge approves only true claims. Advanced agent may be slow, local 3B model may not reliably support tool calls or JSON.

## Reproduction
Run from backend: python -m unittest discover -s tests -v; python -m tests.benchmark_prepared; python -m tests.benchmark_hybrid; python -m custom_llm.evaluate.
