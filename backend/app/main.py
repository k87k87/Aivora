from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.db import init_db
from app.routers import health, prompts, checks, runs, site, audits

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize DB tables on startup
    init_db()
    yield

app = FastAPI(
    title="AI Visibility Checker API",
    description="Backend API for scanning business visibility across Google and AI search channels.",
    version="1.0.0",
    lifespan=lifespan
)

# Setup CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(health.router)
app.include_router(site.router)
app.include_router(prompts.router)
app.include_router(checks.router)
app.include_router(runs.router)
app.include_router(audits.router)

@app.get("/")
async def root():
    return {
        "app": "AI Visibility Checker API",
        "version": "1.0.0",
        "docs": "/docs",
        "channels": settings.get_channel_status()
    }
