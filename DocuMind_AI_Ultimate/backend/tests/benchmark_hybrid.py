"""Measure retrieval mechanics with real Chroma and deterministic fake (not semantic) embeddings."""
import json
import os
import statistics
import tempfile
import time
from pathlib import Path
from unittest.mock import patch
from langchain_chroma import Chroma
from langchain_core.embeddings import DeterministicFakeEmbedding
from app import store
from app.advanced_retrieval import hybrid_search

def run():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        vector=Chroma(collection_name="benchmark_hybrid",embedding_function=DeterministicFakeEmbedding(size=32),persist_directory=str(Path(tmp)/"vec"))
        with patch.object(store,"DATA",Path(tmp)),patch.object(store,"vectorstore",return_value=vector),patch.dict(os.environ,{"RERANKER_ENABLED":"false"}):
            body="\n".join(f"Policy section {i}: The training allowance is INR {1000+i}. Staff need prior approval for travel." for i in range(1000))
            start=time.perf_counter()
            document=store.ingest(body.encode(),"benchmark.txt")
            index_ms=(time.perf_counter()-start)*1000
            samples={"dense":[],"hybrid":[]}
            for i in range(31):
                q=f"training allowance section {i}"
                for mode,call in [("dense",lambda:store.retrieve(q,[document["id"]],3)),("hybrid",lambda:hybrid_search(q,[q,f"training policy {i}","staff allowance"],[document["id"]],5))]:
                    start=time.perf_counter();call();elapsed=(time.perf_counter()-start)*1000
                    if i:samples[mode].append(elapsed)
            return {"chunks":document["chunks"],"index_ms":round(index_ms,3),"queries_per_mode":30,"modes":{mode:{"median_ms":round(statistics.median(values),3),"p95_ms":round(sorted(values)[28],3)} for mode,values in samples.items()},"note":"Local storage and RRF mechanics only; fake embeddings, no model, no neural reranker, no semantic accuracy claim."}

if __name__=="__main__":
    report=run()
    print(json.dumps(report,indent=2))
    Path("tests/hybrid_benchmark.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
