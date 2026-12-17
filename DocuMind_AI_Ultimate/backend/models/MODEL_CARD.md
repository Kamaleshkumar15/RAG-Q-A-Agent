# DocuMind TinyGPT starter checkpoint

This checkpoint is a small randomly initialized decoder-only Transformer trained entirely in this project using CPU PyTorch (not a fine-tune or distillation of Qwen, Gemini, or any other pretrained model).

- 148,992 trainable parameters; 2 Transformer blocks, 4 attention heads, width 64.
- Vocabulary 260 (UTF-8 byte tokenizer), learned position embeddings, 512-token context.
- 500 supervised steps on 4,000 generated synthetic examples, followed by 2,500 steps on a second 10,000-example synthetic set. Batch size 8, AdamW, learning rate 0.001, 4 CPU threads. No unsupervised pretraining in the included checkpoint.
- Final session validation loss: 0.23839 (answer-token cross-entropy). The first training phase ended at 0.67634.
- Separate synthetic test seed, 100 examples: 36 exact answer strings (including abstentions), 18 exact source-span matches. Source matching and correctness are different metrics. The remaining outputs are not reliable. These are generated templates rather than diverse real-world documents.
- English-only synthetic training. Byte tokenization supports Unicode but does not establish multilingual ability.
- Intended use: educational demonstration of decoder-only architecture, training, KV-cached inference, citation validation and RAG integration. Not a general-purpose LLM. Use the exact-source extractor fallback or an existing pretrained model for practical document Q&A.

Training metadata and per-case outputs are included in documind_tiny.json and evaluation.json.
