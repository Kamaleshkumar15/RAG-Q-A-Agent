"""Fast tests without a live LLM. Run from backend: python -m unittest discover -s tests -v"""
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from docx import Document
from pypdf import PdfWriter
from app.documents import extract
from app.main import app

class ExtractTests(unittest.TestCase):
    def test_text(self):
        self.assertEqual(extract(b"hello world", "demo.txt"), [("Text", "hello world")])
    def test_csv(self):
        self.assertEqual(extract(b"Name,Score\nRavi,82", "demo.csv"), [("Row 2", "Name: Ravi | Score: 82")])
    def test_docx(self):
        doc = Document()
        doc.add_paragraph("Important information")
        buf = io.BytesIO()
        doc.save(buf)
        self.assertEqual(extract(buf.getvalue(), "demo.docx"), [("Paragraph 1", "Important information")])
    def test_empty_pdf(self):
        writer = PdfWriter()
        writer.add_blank_page(width=100, height=100)
        buf = io.BytesIO()
        writer.write(buf)
        with self.assertRaisesRegex(ValueError,"No readable text"):
            extract(buf.getvalue(), "demo.pdf")
    def test_unsupported(self):
        with self.assertRaises(ValueError):
            extract(b"x","bad.exe")

class APITests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.doc = {"id":"test-id","name":"demo.txt","size":12,"chunks":1,"created_at":"2026-01-01"}
    def test_health(self):
        self.assertEqual(self.client.get("/api/health").json()["status"],"ok")
    def test_list(self):
        with patch("app.store.list_documents",return_value=[self.doc]):
            self.assertEqual(self.client.get("/api/documents").json(),[self.doc])
    def test_upload(self):
        with patch("app.store.ingest",return_value=self.doc) as ingest:
            response=self.client.post("/api/documents",files={"file":("demo.txt",b"hello world","text/plain")})
            self.assertEqual(response.status_code,201)
            ingest.assert_called_once_with(b"hello world","demo.txt")
    def test_bad_upload(self):
        self.assertEqual(self.client.post("/api/documents",files={"file":("bad.exe",b"xyz")}).status_code,400)
    def test_chat(self):
        answer={"answer":"Hello [S1]","sources":[],"retrieved_count":1,"verification":"insufficient"}
        with patch("app.store.list_documents",return_value=[self.doc]),patch("app.advanced_agent.advanced_events",return_value=iter([{"type":"token","text":answer["answer"]},{"type":"done","result":answer}])) as ask:
            response=self.client.post("/api/chat",json={"question":"What?","document_ids":["test-id"],"mode":"agent"})
            self.assertEqual(response.json()["answer"],answer["answer"])
            ask.assert_called_once_with("What?",["test-id"],[])
    def test_unselected(self):
        with patch("app.store.list_documents",return_value=[self.doc]):
            self.assertEqual(self.client.post("/api/chat",json={"question":"What?","document_ids":[]}).status_code,400)
    def test_remove(self):
        with patch("app.store.remove",return_value=True):
            self.assertEqual(self.client.delete("/api/documents/test-id").json(),{"deleted":True})
    def test_missing(self):
        with patch("app.store.remove",return_value=False):
            self.assertEqual(self.client.delete("/api/documents/test-id").status_code,404)

if __name__ == "__main__":
    unittest.main()
