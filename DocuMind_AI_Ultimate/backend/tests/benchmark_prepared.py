"""Synthetic retrieval latency benchmark, independent of Ollama and PyTorch generation."""
import json
import sqlite3
import tempfile
import time
import statistics
from pathlib import Path
from langchain_core.documents import Document
from app.prepared import schema,write_index,search,answer_snippets

def run():
    with tempfile.TemporaryDirectory() as tmp:
        with sqlite3.connect(Path(tmp)/"benchmark.db") as conn:
            conn.row_factory=sqlite3.Row
            schema(conn)
            chunks=[Document(page_content=f"Employee policy section {i}. Annual training allowance is INR {1000+i}. Work location is office {i}.",metadata={"chunk_id":f"test:{i}","document_id":"test","filename":"synthetic.txt","location":f"Section {i}"}) for i in range(1000)]
            write_index(conn,"test",chunks)
            times=[]
            for i in range(101):
                start=time.perf_counter()
                query=f"What is the annual training allowance in section {i}?"
                docs=search(conn,query,["test"],8)
                answer_snippets(query,docs,3)
                elapsed=(time.perf_counter()-start)*1000
                if i:times.append(elapsed)
            return {"chunks":len(chunks),"queries":len(times),"median_ms":round(statistics.median(times),3),"p95_ms":round(sorted(times)[94],3),"note":"Synthetic prepared index search and sentence selection, not accuracy or UI latency; no LLM or embedding generation."}
if __name__=="__main__":
    result=run()
    print(json.dumps(result,indent=2))
    Path("tests/prepared_benchmark.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
