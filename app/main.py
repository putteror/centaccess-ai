import asyncio
from contextlib import asynccontextmanager
import logging
import os
from typing import AsyncGenerator

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from app.dispatcher import Dispatcher
from app.services import StreamManager
from app.transport.http_router import router as http_router
from app.transport.mqtt_worker import mqtt_worker
from app.utils.image_loader import close_http_client

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

STATIC_DIR = os.path.join(os.path.dirname(__file__), "static")
INDEX_HTML = os.path.join(STATIC_DIR, "index.html")
DOCS_HTML = os.path.join(STATIC_DIR, "docs.html")
DOCS_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "docs")
)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    logger.info("Starting Vision AI Microservice...")
    dispatcher = Dispatcher()
    app.state.dispatcher = dispatcher

    stream_manager = StreamManager(dispatcher)
    app.state.stream_manager = stream_manager

    mqtt_task = asyncio.create_task(mqtt_worker(dispatcher))
    app.state.mqtt_task = mqtt_task

    try:
        yield
    finally:
        logger.info("Shutting down Vision AI Microservice...")
        await stream_manager.shutdown_all()
        mqtt_task.cancel()
        try:
            await mqtt_task
        except asyncio.CancelledError:
            pass

        await close_http_client()
        dispatcher.shutdown()


app = FastAPI(
    title="Vision AI Microservice",
    description="Lightweight, commercial-safe Vision AI Microservice (FastAPI HTTP + MQTT v5)",
    version="1.0.0",
    docs_url="/swagger",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# Enable CORS for browser-based testing
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static files & serve tester UI at root
if os.path.isdir(STATIC_DIR):
    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
    assets_dir = os.path.join(STATIC_DIR, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")


@app.get("/", include_in_schema=False)
async def serve_index() -> FileResponse:
    return FileResponse(INDEX_HTML)


@app.get("/favicon.svg", include_in_schema=False)
async def serve_favicon() -> FileResponse:
    return FileResponse(os.path.join(STATIC_DIR, "favicon.svg"), media_type="image/svg+xml")


@app.get("/docs", include_in_schema=False)
async def serve_docs() -> RedirectResponse:
    return RedirectResponse(url="/#/docs/face")


@app.get("/api/v1/docs/{doc_name}", response_class=PlainTextResponse)
async def get_doc_content(doc_name: str) -> PlainTextResponse:
    """Serve raw markdown documentation file."""
    clean_name = os.path.basename(doc_name.lower().replace(".md", ""))
    doc_file = os.path.join(DOCS_DIR, f"{clean_name}.md")
    if not os.path.isfile(doc_file):
        raise HTTPException(status_code=404, detail=f"File {clean_name}.md not found")

    with open(doc_file, "r", encoding="utf-8") as f:
        content = f.read()

    return PlainTextResponse(content, media_type="text/markdown; charset=utf-8")


app.include_router(http_router)
