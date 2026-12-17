import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from fastapi.testclient import TestClient
from app import fast_rag,store
from app.main import app

class FakeModel:
    def __init__(self):
        self.calls=0
    def stream(self,messages):
        self.calls+=1
        yield SimpleNamespace(content="18")
        yield SimpleNamespace(content=" days [S1]")

class FastRagTests(unittest.TestCase):
    def setUp(self):
        fast_rag.clear_cache()
        self.doc=SimpleNamespace(page_content="Leave: Employees have 18 annual leave days.",metadata={"document_id":"d","filename":"handbook.txt","location":"Text"})
        self.model=FakeModel()
        self.client=TestClient(app)
    def test_stream_and_cache(self):
        with patch("app.store.retrieve",return_value=[self.doc]) as retrieve,patch("app.fast_rag.fast_model",return_value=self.model):
            events=list(fast_rag.events("How many annual leave days?",["d"],[]))
            self.assertEqual([x["text"] for x in events if x["type"]=="token"],["18"," days [S1]"])
            result=events[-1]["result"]
            self.assertEqual(result["sources"][0]["filename"],"handbook.txt")
            self.assertFalse(result["cache_hit"])
            cached=list(fast_rag.events("How many annual leave days?",["d"],[{"role":"user","content":"previous unrelated question"}]))[-1]["result"]
            self.assertTrue(cached["cache_hit"])
            retrieve.assert_called_once()
            self.assertEqual(self.model.calls,1)
    def test_extract_without_model(self):
        with patch("app.store.retrieve",return_value=[self.doc]),patch("app.fast_rag.fast_model",side_effect=AssertionError("must not generate")):
            result=list(fast_rag.events("annual leave",["d"],[],"extract"))[-1]["result"]
            self.assertIn(self.doc.page_content,result["answer"])
            self.assertEqual(result["sources"][0]["label"],"S1")
    def test_follow_up_context(self):
        history=[{"role":"user","content":"What is leave?"}]
        self.assertIn("What is leave?",fast_rag.retrieval_query("How about sick leave?",history))
    def test_cache_scope_and_invalidation(self):
        with patch("app.store.retrieve",return_value=[self.doc]) as retrieve, patch("app.fast_rag.fast_model",return_value=self.model):
            list(fast_rag.events("annual leave",["d"],[]))
            list(fast_rag.events("annual leave",["other"],[]))
            fast_rag.clear_cache()
            list(fast_rag.events("annual leave",["d"],[]))
            self.assertEqual(retrieve.call_count,3)
    def test_api_ndjson(self):
        with patch("app.store.list_documents",return_value=[{"id":"d"}]),patch("app.store.retrieve",return_value=[self.doc]),patch("app.fast_rag.fast_model",return_value=self.model):
            response=self.client.post("/api/chat/stream",json={"question":"annual leave","document_ids":["d"],"mode":"fast"})
            self.assertEqual(response.status_code,200)
            events=[json.loads(line) for line in response.text.splitlines()]
            self.assertEqual(events[-1]["type"],"done")
            self.assertEqual(events[-1]["result"]["answer"],"18 days [S1]")
    def test_invalid_selection(self):
        with patch("app.store.list_documents",return_value=[]):
            self.assertEqual(self.client.post("/api/chat/stream",json={"question":"leave","document_ids":["d"]}).status_code,400)
    def test_error_does_not_cache(self):
        class Broken:
            def stream(self,messages):
                yield SimpleNamespace(content="partial")
                raise RuntimeError("broken")
        with patch("app.store.list_documents",return_value=[{"id":"d"}]),patch("app.store.retrieve",return_value=[self.doc]),patch("app.fast_rag.fast_model",return_value=Broken()):
            response=self.client.post("/api/chat/stream",json={"question":"annual leave","document_ids":["d"],"mode":"fast"})
            self.assertEqual(json.loads(response.text.splitlines()[-1])["type"],"error")
            self.assertEqual(len(fast_rag.CACHE),0)
