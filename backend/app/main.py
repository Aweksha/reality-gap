from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.endpoints import health
from app.api.v1.router import api_router
from app.core.config import settings

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Read-only public data API for the REALity Gap affordability engine.",
    debug=settings.debug,
    docs_url="/docs" if settings.environment == "development" else None,
    redoc_url="/redoc" if settings.environment == "development" else None,
    openapi_url=("/openapi.json" if settings.environment == "development" else None),
)

# MVP 1 is read-only: GET requests from known origins only (NFR-7).
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origin_list,
    allow_credentials=False,
    allow_methods=["GET"],
    allow_headers=["Accept"],
)

# /health sits at the root; public-data endpoints live under /v1.
app.include_router(health.router)
app.include_router(api_router, prefix="/v1")


@app.get("/", tags=["Root"])
def root() -> dict[str, str]:
    return {
        "message": "Welcome to the REALity Gap API",
        "version": settings.app_version,
    }
