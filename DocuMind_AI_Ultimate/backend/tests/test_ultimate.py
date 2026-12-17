import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from fastapi.testclient import TestClient
from langchain_chroma import Chroma
from langchain_core.embeddings import DeterministicFakeEmbedding
from serve import app
from app import store,fast_rag

class UltimateSmoke(unittest.TestCase):
    def test_prebuilt_assets(self):
        import re
        client=TestClient(app)
        page=client.get("/")
        self.assertEqual(page.status_code,200)
        self.assertIn('id="root"',page.text)
        for asset in re.findall(r'(?:src|href)="(/assets/[^"]+)"',page.text):
            resp=client.get(asset)
            self.assertEqual(resp.status_code,200)
            self.assertGreater(len(resp.content),100)
        self.assertEqual(client.get("/health").json()["status"],"ok")
        self.assertEqual(client.get("/docs").status_code,200)

    def test_upload_instant_quick_delete(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            vector=Chroma(collection_name="ultimate_smoke",embedding_function=DeterministicFakeEmbedding(size=16),persist_directory=str(Path(tmp)/"chroma"))
            with patch.object(store,"DATA",Path(tmp)),patch.object(store,"vectorstore",return_value=vector):
                client=TestClient(app)
                result=client.post("/api/documents",files={"file":("policy.txt",b"Employees receive 18 annual leave days.","text/plain")})
                self.assertEqual(result.status_code,201)
                doc=result.json()["id"]
                body={"question":"How many annual leave days?","document_ids":[doc]}
                with patch.object(store,"retrieve",side_effect=AssertionError("Instant must not search dense")),patch.object(fast_rag,"fast_model",side_effect=AssertionError("Instant must not generate")):
                    answer=client.post("/api/chat",json=body).json()
                    self.assertIn("18 annual leave days",answer["answer"])
                    self.assertFalse(answer["cache_hit"])
                    self.assertTrue(client.post("/api/chat",json=body).json()["cache_hit"])
                model=SimpleNamespace(stream=lambda m:iter([SimpleNamespace(content="18 days "),SimpleNamespace(content="[S1]")]))
                with patch.object(fast_rag,"fast_model",return_value=model),patch.object(store,"prepared_search",side_effect=AssertionError("Quick mode uses dense retrieval")):
                    stream=client.post("/api/chat/stream",json={**body,"mode":"quick"})
                    events=[json.loads(line) for line in stream.text.splitlines()]
                    self.assertEqual(events[-1]["result"]["verification"],"citation_checked")
                    self.assertEqual(len([e for e in events if e["type"]=="token"]),2)
                self.assertEqual(client.delete("/api/documents/"+doc).status_code,200)
                self.assertEqual(client.post("/api/chat",json=body).status_code,400)
                self.assertEqual(len(fast_rag.CACHE),0)
