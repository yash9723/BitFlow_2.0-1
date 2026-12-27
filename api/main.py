"""
main.py — FastAPI application factory
======================================

This is the entry-point module for uvicorn:
    uvicorn api.main:app --reload

What it does:
  1. Creates the FastAPI app with OpenAPI metadata
  2. Registers the lifespan context (startup / shutdown hooks)
  3. Attaches CORS middleware
  4. Attaches global exception handlers from exceptions.py
  5. Mounts routers from routes/simulate.py and routes/health.py
  6. Exposes a root redirect to /docs for convenience

Nothing here contains business logic — this file is intentionally thin.
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import RedirectResponse

from api.config import settings
from api.exceptions import VerilogSandboxError, sandbox_error_handler, unhandled_error_handler
from api.routes.asic import router as asic_router
from api.routes.firmware import router as firmware_router
from api.routes.hdl import formal_router, vhdl_router
from api.routes.health import router as health_router
from api.routes.pair import router as pair_router, running as pair_running
from api.routes.simulate import router as simulate_router
from api.routes.style import router as style_router
from api.routes.synthesize import board_router, equivalence_router, fpga_router, metrics_router, rtl_router, router as synthesize_router
from api.utils import configure_logging


# =============================================================================
# Lifespan — startup and shutdown hooks
# =============================================================================

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """
    Code before `yield` runs at startup; code after `yield` runs at shutdown.

    FastAPI's lifespan replaces the deprecated @app.on_event("startup")
    decorators and is the modern way to manage resources that live as long
    as the process.
    """
    # ── Startup ──────────────────────────────────────────────────────────────
    configure_logging(settings.log_level)

    import logging
    logger = logging.getLogger(__name__)
    logger.info("BitFlow simulation API starting up")
    logger.info("Timeout default : %ds  (max %ds)", settings.timeout_seconds, settings.max_timeout_seconds)
    logger.info("Concurrent runs : %d light, %d heavy (0 = shared)",
                settings.max_concurrent_simulations, settings.max_heavy_simulations)

    # Warm the tools in the background: the server answers requests at once, and the first real
    # run no longer pays for a cold start (api/warmup.py; WARMUP=false turns it off).
    warm_task = None
    if settings.warmup:
        import asyncio
        from api.warmup import warm_up
        warm_task = asyncio.create_task(warm_up())

    async with pair_running():   # pair mode's sync server (api/routes/pair.py)
        yield  # ← application runs here

    if warm_task is not None and not warm_task.done():
        warm_task.cancel()

    # ── Shutdown ─────────────────────────────────────────────────────────────
    logger.info("BitFlow simulation API shutting down")


# =============================================================================
# App factory
# =============================================================================

def create_app() -> FastAPI:
    """
    Build and return the configured FastAPI application.

    Separating construction into a factory function makes it easy to
    create test instances with patched settings (call create_app() in
    conftest.py after monkey-patching the settings object).
    """
    app = FastAPI(
        title       = "BitFlow Simulation API",
        description = (
            "Compiles, simulates, synthesizes and checks HDL designs for BitFlow "
            "(Icarus Verilog, Verilator, GHDL, Yosys, nextpnr, OpenSTA)."
        ),
        version     = "1.0.0",
        docs_url    = "/docs" if settings.enable_docs else None,
        redoc_url   = "/redoc" if settings.enable_docs else None,
        openapi_url = "/openapi.json" if settings.enable_docs else None,
        lifespan    = lifespan,
    )

    # ── CORS ─────────────────────────────────────────────────────────────────
    # Browsers don't call this API: the frontend's server does, with a Bearer token.
    # No cookies are involved, so credentials stay off (with the default "*" origins,
    # allowing them would let any site make credentialed requests).
    app.add_middleware(
        CORSMiddleware,
        allow_origins     = settings.cors_origins,
        allow_credentials = False,
        allow_methods     = ["GET", "POST"],
        allow_headers     = ["*"],
    )

    # ── Compression ──────────────────────────────────────────────────────────
    # Waveforms travel as base64 VCD inside the JSON and compress several-fold.
    # Level 4 keeps the CPU cost small on a fractional-CPU host.
    app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=4)

    # ── Exception handlers ────────────────────────────────────────────────────
    # VerilogSandboxError and all its subclasses → structured JSON 4xx/5xx
    app.add_exception_handler(VerilogSandboxError, sandbox_error_handler)
    # Everything else → safe generic 500
    app.add_exception_handler(Exception, unhandled_error_handler)

    # ── Routers ───────────────────────────────────────────────────────────────
    app.include_router(health_router)    # GET /health, GET /status
    app.include_router(simulate_router)  # POST /simulate, POST /simulate/upload
    app.include_router(synthesize_router)  # POST /synthesize
    app.include_router(rtl_router)         # POST /rtl (check runs' CDC)
    app.include_router(equivalence_router)  # POST /equivalence
    app.include_router(metrics_router)  # POST /metrics
    app.include_router(board_router)  # POST /board
    app.include_router(style_router)  # POST /style/lint, POST /style/format
    app.include_router(fpga_router)  # POST /fpga
    app.include_router(vhdl_router)  # POST /vhdl
    app.include_router(formal_router)  # POST /formal
    app.include_router(asic_router)  # POST /asic
    app.include_router(firmware_router)  # POST /firmware/build
    app.include_router(pair_router)  # WS /pair/{room}, POST /pair/close

    # ── Root redirect ─────────────────────────────────────────────────────────
    @app.get("/", include_in_schema=False)
    def root():
        """Root endpoint."""
        if settings.enable_docs:
            return RedirectResponse(url="/docs")
        return {"status": "ok", "service": "BitFlow Simulation API"}

    return app


# Module-level app instance — this is what uvicorn imports
app = create_app()
