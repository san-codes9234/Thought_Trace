"""Thought Trace — FastAPI Backend Application Entrypoint."""
import logging
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.app.core.config import settings
from backend.app.api import api_v1_router
from backend.app.api.health import health_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("thought_trace.api")

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Intelligent learning and assessment-readiness backend API service.",
    version="1.0.0",
    docs_url="/docs" if not settings.is_production else None,
    redoc_url="/redoc" if not settings.is_production else None,
)

# Explicit CORS Origins Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


# Standard Error Handlers (RFC 7807 aligned, masks internal exceptions)
@app.exception_handler(HTTPException)
async def http_exception_handler(_: Request, exc: HTTPException) -> JSONResponse:
    """Format HTTPExceptions uniformly without exposing internal state."""
    headers = getattr(exc, "headers", None)
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "type": f"https://thoughttrace.dev/errors/{exc.status_code}",
            "title": exc.detail if isinstance(exc.detail, str) else "HTTP Error",
            "status": exc.status_code,
            "detail": exc.detail,
        },
        headers=headers,
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    """Format request validation errors according to RFC 7807 problem details."""
    errors = []
    for err in exc.errors():
        field = ".".join(str(loc) for loc in err.get("loc", []))
        errors.append(
            {
                "field": field,
                "message": err.get("msg", "Invalid value"),
            }
        )

    return JSONResponse(
        status_code=getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422),
        content={
            "type": "https://thoughttrace.dev/errors/validation-error",
            "title": "Unprocessable Entity",
            "status": 422,
            "detail": "Request payload failed schema validation",
            "errors": errors,
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_: Request, exc: Exception) -> JSONResponse:
    """Catch-all error handler. Masks stack traces and internal secrets from client responses."""
    logger.exception("Unhandled internal server exception: %s", type(exc).__name__)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "type": "https://thoughttrace.dev/errors/internal-server-error",
            "title": "Internal Server Error",
            "status": 500,
            "detail": "An unexpected server error occurred.",
        },
    )


# Root level liveness & readiness check probes
app.include_router(health_router, tags=["Health"])

# Versioned API routes (/api/v1)
app.include_router(api_v1_router, prefix=settings.API_V1_STR)
