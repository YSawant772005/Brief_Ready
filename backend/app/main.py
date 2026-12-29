import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api import health, items, projects, spa
from app.api.errors import install_error_handlers
from app.api.middleware import AppMiddleware
from app.config import Settings, get_settings
from app.db import Database
from app.knowledge.loader import load_graph
from app.logging import configure_logging
from app.services.cleanup import cleanup, cleanup_daily
from app.services.runs import AppContext

API_PREFIX = "/api/v1"
MIN_SECRET_LENGTH = 16


def _with_safe_secret(settings: Settings) -> Settings:
    secret = settings.cookie_secret.get_secret_value()
    default = Settings.model_fields["cookie_secret"].default
    if settings.is_production:
        if secret == default.get_secret_value() or len(secret) < MIN_SECRET_LENGTH:
            raise RuntimeError("COOKIE_SECRET must be set to a long random value in production")
    elif not secret:
        return settings.model_copy(update={"cookie_secret": default})
    return settings


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = _with_safe_secret(settings or get_settings())
    configure_logging()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        load_graph()
        database = Database(settings.database_url)
        await database.create_tables()
        context = AppContext(settings, database)
        app.state.context = context
        await cleanup(context)
        cleaner = asyncio.create_task(cleanup_daily(context))
        try:
            yield
        finally:
            cleaner.cancel()
            await context.stop()
            await database.dispose()

    app = FastAPI(
        title="BriefReady",
        lifespan=lifespan,
        openapi_url=f"{API_PREFIX}/openapi.json",
        docs_url=None if settings.is_production else "/api/docs",
        redoc_url=None,
    )
    app.add_middleware(AppMiddleware, production=settings.is_production)
    install_error_handlers(app)
    for router in (health.router, projects.router, items.router):
        app.include_router(router, prefix=API_PREFIX)
    spa.install_frontend(app, settings.frontend_dist)
    return app


app = create_app()
