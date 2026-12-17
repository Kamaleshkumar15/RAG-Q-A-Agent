import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from langchain_chroma import Chroma
from langchain_core.embeddings import DeterministicFakeEmbedding
from app import store,fast_rag,prepared
from app.main import app

class PreparedTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(self.temp.cleanup)
        self.vector=Chroma(collection_name="prepared_"+Path(self.temp.name).name+"x",embedding_function=DeterministicFakeEmbedding(size=16))
        self.patches=[patch.object(store,"DATA",Path(self.temp.name)),patch.object(store,"vectorstore",return_value=self.vector)]
        for p in self.patches:p.start();self.addCleanup(p.stop)
        fast_rag.clear_cache()
        self.doc=store.ingest(b"Employees receive 18 days of annual paid leave. Training allowance is INR 12,000. Travel reimbursement requires approval.","handbook.txt")
        self.other=store.ingest(b"Employees receive 99 days of annual paid leave.","other.txt")
    def test_upload_prepares(self):
        self.assertEqual(store.preparation_status(),{"prepared":2,"total":2})
    def test_keyword_scope_and_no_generation(self):
        with patch.object(store,"retrieve",side_effect=AssertionError("No semantic call")),patch.object(store,"vectorstore",side_effect=AssertionError("No vector access")),patch.object(fast_rag,"fast_model",side_effect=AssertionError("No LLM call")):
            events=list(fast_rag.events("How many annual paid leave days?",[self.doc["id"]],[],"instant"))
        result=events[-1]["result"]
        self.assertIn("18 days",result["answer"])
        self.assertNotIn("99 days",result["answer"])
        self.assertEqual(result["sources"][0]["filename"],"handbook.txt")
        self.assertEqual(result["retrieval_method"],"prepared_keyword")
    def test_default_api(self):
        with patch.object(store,"retrieve",side_effect=AssertionError("No semantic call")):
            response=TestClient(app).post("/api/chat/stream",json={"question":"What is the training allowance?","document_ids":[self.doc["id"]]})
        self.assertEqual(response.status_code,200)
        result=json.loads(response.text.splitlines()[-1])["result"]
        self.assertEqual(result["mode"],"instant")
        self.assertIn("12,000",result["answer"])
    def test_unrelated_query(self):
        result=list(fast_rag.events("Who is CEO?",[self.doc["id"]],[],"instant"))[-1]["result"]
        self.assertEqual(result["sources"],[])
        self.assertIn("No clear keyword match",result["answer"])
    def test_migration_from_existing_vector_index(self):
        with store.db() as conn:prepared.remove_index(conn,self.doc["id"])
        self.assertEqual(store.preparation_status()["prepared"],1)
        store.ensure_prepared([self.doc["id"]])
        self.assertEqual(store.preparation_status()["prepared"],2)
        self.assertTrue(store.prepared_search("annual leave",[self.doc["id"]]))
    def test_delete_index(self):
        store.remove(self.doc["id"])
        self.assertEqual(store.preparation_status(),{"prepared":1,"total":1})
        self.assertEqual(store.prepared_search("annual leave",[self.doc["id"]]),[])

    def test_fast_prepared_first(self):
        from types import SimpleNamespace
        generator=SimpleNamespace(stream=lambda messages:[SimpleNamespace(content="18 days [S1]")])
        with patch.object(store,"retrieve",side_effect=AssertionError("Strong keyword match should avoid semantic call")),patch.object(fast_rag,"fast_model",return_value=generator):
            result=list(fast_rag.events("How many annual paid leave days?",[self.doc["id"]],[],"fast"))[-1]["result"]
        self.assertEqual(result["retrieval_method"],"prepared_keyword")
        self.assertEqual(result["answer"],"18 days [S1]")
