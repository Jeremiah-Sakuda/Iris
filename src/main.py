"""FastAPI app entry point — Iris backend."""
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pathlib import Path

from src.api.websocket import router as ws_router

app = FastAPI(
    title="Iris",
    description="AI Companion for Independent Aging",
    version="0.1.0",
)

# WebSocket and API routes
app.include_router(ws_router, tags=["websocket"])

# Health check for Cloud Run
@app.get("/health")
def health():
    return {"status": "ok"}


# Serve frontend static files
frontend_dir = Path(__file__).resolve().parent.parent / "frontend"
if frontend_dir.exists():
    app.mount("/static", StaticFiles(directory=frontend_dir), name="static")

    @app.get("/")
    def index():
        return FileResponse(frontend_dir / "index.html")

    @app.get("/caregiver")
    def caregiver():
        return FileResponse(frontend_dir / "caregiver.html")
