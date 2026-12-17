"""Real Chroma, SQLite FTS and LangGraph with fake model responses."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from langchain_chroma import Chroma
from langchain_core.embeddings import DeterministicFakeEmbedding
from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage
from app import store,advanced_agent as agent
from app.advanced_retrieval import hybrid_search,reciprocal_rank_fusion

class ToolCapableFake(FakeMessagesListChatModel):
    def bind_tools(self,tools,**kwargs):
        return self

class RAGIntegration(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(self.temp.cleanup)
        vector=Chroma(collection_name="test_"+Path(self.temp.name).name.replace("-","_")+"x",embedding_function=DeterministicFakeEmbedding(size=16))
        for p in [patch.object(store,"DATA",Path(self.temp.name)),patch.object(store,"vectorstore",return_value=vector),patch.dict("os.environ",{"RERANKER_ENABLED":"false"})]:
            p.start();self.addCleanup(p.stop)
        self.doc=store.ingest(b"Employees have 18 annual leave days.","handbook.txt")
        self.other=store.ingest(b"Travel reimbursement is 5000 rupees.","travel.txt")
    def test_keyword_scope(self):
        ids=[self.doc["id"]]
        self.assertEqual(len(store.prepared_search("annual leave",ids,3)),1)
        self.assertEqual(store.prepared_search("reimbursement",ids,3),[])
        self.assertEqual(store.prepared_search("reimbursement",[self.other["id"]],3)[0].metadata["filename"],"travel.txt")
    def test_hybrid(self):
        results,trace=hybrid_search("annual leave",["annual leave","leave days"],[self.doc["id"]],4)
        self.assertEqual(results[0].metadata["document_id"],self.doc["id"])
        self.assertGreater(trace["keyword_hits"],0)
        self.assertEqual(len(results),1)
    def test_agent_grounding(self):
        model=ToolCapableFake(responses=[
            AIMessage(content='{"standalone":"annual leave days","alternatives":["leave entitlement"],"overview":false}'),
            AIMessage(content="",tool_calls=[{"name":"search_documents","args":{"query":"leave days"},"id":"call_1","type":"tool_call"}]),
            AIMessage(content="18 days. [S1]"),
            AIMessage(content='{"status":"supported","feedback":"Supported by S1."}')
        ])
        with patch.object(agent,"get_model",return_value=model):
            result=agent.answer_question("How many leave days?",[self.doc["id"]],[])
        self.assertEqual(result["verification"],"supported")
        self.assertEqual(result["sources"][0]["filename"],"handbook.txt")
        self.assertEqual(result["retrieved_count"],1)
        self.assertTrue(any(s["stage"]=="generation" and s["tool_calls"]==1 for s in result["trace"]))
    def test_invalid_citation_repair(self):
        model=ToolCapableFake(responses=[
            AIMessage(content='{"standalone":"leave","alternatives":[],"overview":false}'),
            AIMessage(content="99 days [S99]"),
            AIMessage(content="18 days [S1]"),
            AIMessage(content='{"status":"supported","feedback":"corrected"}')
        ])
        with patch.object(agent,"get_model",return_value=model):
            result=agent.answer_question("Leave days?",[self.doc["id"]],[])
        self.assertEqual(result["answer"],"18 days [S1]")
        self.assertTrue(any(s["stage"]=="repair" for s in result["trace"]))
    def test_unsupported_abstention(self):
        model=ToolCapableFake(responses=[
            AIMessage(content='{"standalone":"CEO","alternatives":[],"overview":false}'),
            AIMessage(content="CEO is x. [S1]"),
            AIMessage(content='{"status":"unsupported","feedback":"No CEO evidence."}'),
            AIMessage(content="CEO is x. [S1]"),
            AIMessage(content='{"status":"unsupported","feedback":"No evidence."}')
        ])
        with patch.object(agent,"get_model",return_value=model):
            result=agent.answer_question("CEO?",[self.doc["id"]],[])
        self.assertEqual(result["verification"],"insufficient")
        self.assertEqual(result["sources"],[])
    def test_delete(self):
        self.assertTrue(store.remove(self.doc["id"]))
        self.assertEqual(store.prepared_search("annual",[self.doc["id"]],3),[])
        self.assertEqual(store.retrieve("leave",[self.doc["id"]],3),[])
        self.assertEqual(store.list_documents()[0]["id"],self.other["id"])


    def test_rerank_invoked(self):
        class Reranker:
            def predict(self, pairs, show_progress_bar=False):
                self.pairs=pairs
                return [float(i) for i in range(len(pairs))]
        reranker=Reranker()
        with patch.dict("os.environ",{"RERANKER_ENABLED":"true"}),patch("app.advanced_retrieval.cross_encoder",return_value=reranker):
            results,trace=hybrid_search("leave",["leave"],[self.doc["id"],self.other["id"]],2)
        self.assertTrue(trace["reranked"])
        self.assertGreater(len(reranker.pairs),0)
        self.assertEqual(len(results),2)

    def test_rerank_fallback(self):
        with patch.dict("os.environ",{"RERANKER_ENABLED":"true"}),patch("app.advanced_retrieval.cross_encoder",side_effect=RuntimeError("mock download failure")):
            results,trace=hybrid_search("leave",["leave"],[self.doc["id"]],2)
        self.assertFalse(trace["reranked"])
        self.assertIsNotNone(trace["warning"])
        self.assertTrue(results)

    def test_quick_mode(self):
        model=ToolCapableFake(responses=[AIMessage(content="18 days [S1]")])
        with patch.object(agent,"get_model",return_value=model):
            result=agent.answer_question("Leave?",[self.doc["id"]],[],mode="quick")
        self.assertEqual(result["verification"],"citation_checked")
        self.assertEqual(result["mode"],"quick")
        self.assertEqual(result["trace"][0]["keyword_hits"],0)

    def test_advanced_stream_and_cache(self):
        import json
        from fastapi.testclient import TestClient
        from app import fast_rag
        from app.main import app
        fast_rag.clear_cache()
        model=ToolCapableFake(responses=[
            AIMessage(content='{"standalone":"annual leave","alternatives":["leave days"]}'),
            AIMessage(content="18 days [S1]"),
            AIMessage(content='{"status":"supported","feedback":"supported"}')
        ])
        body={"question":"How many annual leave days?","mode":"advanced","document_ids":[self.doc["id"]]}
        with patch.object(agent,"get_model",return_value=model) as factory:
            client=TestClient(app)
            first=client.post("/api/chat/stream",json=body)
            events=[json.loads(line) for line in first.text.splitlines()]
            self.assertEqual(first.status_code,200)
            self.assertEqual(events[-1]["result"]["verification"],"supported")
            self.assertGreaterEqual(sum(e["type"]=="status" for e in events),5)
            second=client.post("/api/chat",json=body).json()
            self.assertTrue(second["cache_hit"])
            factory.assert_called_once()
        self.assertEqual(events[-1]["result"]["sources"][0]["filename"],"handbook.txt")

    def test_unparseable_judge_abstains(self):
        model=ToolCapableFake(responses=[
            AIMessage(content='{"standalone":"leave","alternatives":[]}'),
            AIMessage(content="18 days [S1]"),
            AIMessage(content="invalid JSON")
        ])
        with patch.object(agent,"get_model",return_value=model):
            result=agent.answer_question("Leave days?",[self.doc["id"]],[])
        self.assertEqual(result["verification"],"insufficient")
        self.assertFalse(result["sources"])
