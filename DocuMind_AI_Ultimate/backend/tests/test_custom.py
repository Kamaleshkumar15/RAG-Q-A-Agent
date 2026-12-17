import unittest
from unittest.mock import patch
from types import SimpleNamespace
import torch
from torch.nn import functional as F
from custom_llm.tokenizer import TOKENIZER as T
from custom_llm.model import TinyGPT,ModelConfig
from custom_llm.dataset import qa_tokens
from custom_llm.inference import validate,answer_custom,checkpoint_path,load_model
from app.fast_rag import events

class CustomLLMTests(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(2)
        self.passages=[{"label":"S1","excerpt":"Employees receive 18 days of leave.","filename":"demo.txt","document_id":"d","location":"Text"}]
    def test_byte_tokenizer_unicode(self):
        text="Hello வணக்கம்"
        self.assertEqual(T.decode(T.encode(text)),text)
        self.assertEqual(T.vocab_size,260)
    def test_training_loss_and_mask(self):
        x,y=qa_tokens({"question":"How many days?","passages":self.passages,"answer":"S1|18 days"},128)
        self.assertEqual(len(x),len(y))
        self.assertIn(-100,y)
        self.assertEqual(y[-1],T.EOS)
        model=TinyGPT(ModelConfig(context=128,width=32,layers=1,heads=4,dropout=0))
        logits,_=model(torch.tensor([x]))
        loss=F.cross_entropy(logits.view(-1,260),torch.tensor(y))
        self.assertTrue(torch.isfinite(loss))
        loss.backward()
        self.assertTrue(any(p.grad is not None for p in model.parameters()))
    def test_kv_cache_equivalence(self):
        torch.manual_seed(0)
        model=TinyGPT(ModelConfig(context=64,width=32,layers=2,heads=4,dropout=0)).eval()
        tokens=torch.tensor([[257,65,66,67]])
        with torch.no_grad():
            full,_=model(tokens)
            _,cache=model(tokens[:,:-1])
            incremental,_=model(tokens[:,-1:],cache)
        self.assertTrue(torch.allclose(full[:,-1],incremental[:,-1],atol=1e-5))
    def test_causality(self):
        model=TinyGPT(ModelConfig(context=64,width=32,layers=1,heads=4,dropout=0)).eval()
        with torch.no_grad():
            a,_=model(torch.tensor([[257,65,66]]))
            b,_=model(torch.tensor([[257,65,99]]))
        self.assertTrue(torch.allclose(a[:,:2],b[:,:2],atol=1e-5))
    def test_validation(self):
        self.assertEqual(validate("S1|18 days",self.passages)[0],"18 days")
        self.assertIsNone(validate("S1|8 days",self.passages))
        self.assertIsNone(validate("S2|18 days",self.passages))
        self.assertIsNone(validate("S1|99 days",self.passages))
    def test_checkpoint_inference(self):
        path=checkpoint_path()
        if not path.is_file():self.skipTest("Train or install a checkpoint")
        model=load_model(str(path),path.stat().st_mtime_ns)
        self.assertGreater(model.count_parameters(),0)
        response,sources,status=answer_custom("How many leave days?",self.passages)
        self.assertIn(status,["exact_match","extract_fallback"])
        self.assertTrue(response)
        self.assertTrue(sources)
    def test_custom_route_no_ollama_generation(self):
        doc=SimpleNamespace(page_content=self.passages[0]["excerpt"],metadata={"filename":"demo.txt","location":"Text","document_id":"d"})
        with patch("app.store.retrieve",return_value=[doc]),patch("app.fast_rag.fast_model",side_effect=AssertionError("No pretrained generator")),patch("custom_llm.inference.answer_custom",return_value=("18 days [S1]",self.passages,"exact_match")):
            result=list(events("Leave?",["d"],[],"custom"))[-1]["result"]
        self.assertEqual(result["custom_status"],"exact_match")
        self.assertEqual(result["mode"],"custom")

    def test_custom_api_actual_checkpoint(self):
        from fastapi.testclient import TestClient
        from app.main import app
        import json
        if not checkpoint_path().exists():self.skipTest("Checkpoint not installed")
        doc=SimpleNamespace(page_content=self.passages[0]["excerpt"],metadata={"filename":"demo.txt","location":"Text","document_id":"d"})
        with patch("app.store.list_documents",return_value=[{"id":"d"}]),patch("app.store.retrieve",return_value=[doc]),patch("app.fast_rag.fast_model",side_effect=AssertionError("No pretrained generator")):
            resp=TestClient(app).post("/api/chat/stream",json={"question":"How many days of leave?","document_ids":["d"],"mode":"custom"})
        self.assertEqual(resp.status_code,200)
        result=json.loads(resp.text.splitlines()[-1])["result"]
        self.assertIn(result["custom_status"],["exact_match","extract_fallback"])
        self.assertEqual(result["mode"],"custom")
        self.assertTrue(result["sources"])
