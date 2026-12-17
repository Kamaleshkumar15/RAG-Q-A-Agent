"""Extract text with meaningful source locations."""
import csv
import io
from pathlib import Path

ALLOWED = {".pdf", ".docx", ".txt", ".csv"}
MAX_TEXT = 2_000_000

def extract(data: bytes, name: str) -> list[tuple[str, str]]:
    suffix = Path(name).suffix.lower()
    if suffix not in ALLOWED:
        raise ValueError("Supported formats: PDF, DOCX, TXT and CSV.")
    if suffix == ".pdf":
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise ValueError("Password-protected PDFs are not supported.")
        parts = [(f"Page {i}", page.extract_text() or "")
                 for i, page in enumerate(reader.pages, 1)]
    elif suffix == ".docx":
        from docx import Document
        doc = Document(io.BytesIO(data))
        parts = [(f"Paragraph {i}", p.text) for i, p in enumerate(doc.paragraphs, 1)]
        for i, table in enumerate(doc.tables, 1):
            parts.append((f"Table {i}", "\n".join(" | ".join(c.text for c in row.cells) for row in table.rows)))
    elif suffix == ".csv":
        rows = csv.reader(io.StringIO(data.decode("utf-8-sig")))
        header = next(rows, [])
        parts = []
        for i, row in enumerate(rows, 2):
            parts.append((f"Row {i}", " | ".join(f"{header[j] if j < len(header) else f'Column {j+1}'}: {value}" for j, value in enumerate(row))))
    else:
        raw = data.decode("utf-8-sig")
        parts = [("Text", raw)]
    parts = [(location, value.strip()) for location, value in parts if value.strip()]
    if not parts:
        raise ValueError("No readable text found. Scanned PDFs need OCR first.")
    if sum(len(value) for _, value in parts) > MAX_TEXT:
        raise ValueError("Document exceeds the extracted text limit (2 million characters).")
    return parts
