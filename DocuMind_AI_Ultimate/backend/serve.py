"""Serve the prebuilt React UI and existing FastAPI API on one localhost port."""
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from app.main import app

ui = Path(__file__).resolve().parent / "frontend_dist"
if not (ui / "index.html").is_file():
    raise RuntimeError("Missing frontend_dist/index.html. Copy the frontend_dist folder next to serve.py.")

# Mount AFTER the existing API routes to preserve /api and /docs.
app.mount("/", StaticFiles(directory=str(ui), html=True), name="frontend")
