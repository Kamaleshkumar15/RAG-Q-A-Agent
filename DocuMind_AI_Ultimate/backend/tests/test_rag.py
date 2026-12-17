"""Chroma and LangChain integration using deterministic fake model outputs; no model download."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

class RAGIntegration(unittest.TestCase):
    def test_index_retrieve_agent_delete(self):
        from langchain_chroma import Chroma
        from langchain_core.embeddings import DeterministicFakeEmbedding
        from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
        from langchain_core.messages import AIMessage
        from app import store, agent

        class ToolCapableFake(FakeMessagesListChatModel):
            def bind_tools(self, tools, **kwargs):
                return self

        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as temp:
            vector = Chroma(collection_name="test_documind", embedding_function=DeterministicFakeEmbedding(size=16))
            with patch.object(store,"DATA",Path(temp)), patch.object(store,"vectorstore",return_value=vector):
                doc = store.ingest(b"Employees have 18 annual leave days.", "handbook.txt")
                other = store.ingest(b"An unrelated document.", "other.txt")
                self.assertEqual(len(store.list_documents()),2)
                found = store.retrieve("annual leave", [doc["id"]], 3)
                self.assertEqual(len(found),1)
                self.assertEqual(found[0].metadata["document_id"],doc["id"])
                model = ToolCapableFake(responses=[
                    AIMessage(content="", tool_calls=[{"name":"search_documents","args":{"query":"leave days"},"id":"call_1","type":"tool_call"}]),
                    AIMessage(content="18 days. [S1] [S99]")
                ])
                with patch.object(agent,"get_model",return_value=model):
                    result = agent.answer_question("How many leave days?",[doc["id"]],[])
                self.assertEqual(result["sources"][0]["filename"],"handbook.txt")
                self.assertIn("[unverified reference]",result["answer"])
                self.assertEqual(result["retrieved_count"],1)
                self.assertTrue(store.remove(doc["id"]))
                self.assertEqual(store.retrieve("leave",[doc["id"]],3),[])
                self.assertEqual(store.list_documents()[0]["id"],other["id"])
