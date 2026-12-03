"""App factory: middleware, error handlers and the module routers.

API only: the web app is deployed separately and calls this server
cross-origin with credentials. Listens on loopback only; TLS and the public
hostname belong to the tunnel.
"""

from __future__ import annotations

import logging
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from tazko import __version__
from tazko.core import errors
from tazko.core.config import Settings, load_settings
from tazko.core.deps import require_same_origin
from tazko.core.secret import load_secret
from tazko.db import Database
from tazko.db.tenant import Tenants
from tazko.modules import auth, health
from tazko.modules.activity import router as activity_router
from tazko.modules.admin import router as admin_router
from tazko.modules.auth.google import GoogleProvider
from tazko.modules.boards import router as boards_router
from tazko.modules.cards import router as cards_router
from tazko.modules.checklists import router as checklists_router
from tazko.modules.comments import router as comments_router
from tazko.modules.invites import router as invites_router
from tazko.modules.labels import router as labels_router
from tazko.modules.orgs import router as orgs_router
from tazko.modules.projects import router as projects_router

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Open control.db (migrating it) before the first request; company files
    open on first use. Everything is closed after the last request."""
    settings: Settings = app.state.settings
    # Private to the service user: company data, sessions and the secret live here.
    settings.data_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    app.state.secret = load_secret(settings)
    app.state.control = Database(settings.data_dir / "control.db", "control", readers=4)
    app.state.tenants = Tenants(settings.data_dir)
    try:
        yield
    finally:
        app.state.tenants.close()
        app.state.control.close()


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    # The internal API is not published: no docs pages and no /openapi.json.
    # The public document arrives with /api/v1.
    app = FastAPI(
        title="Tazko",
        version=__version__,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
        # Every write route checks Origin, including routes added later.
        dependencies=[Depends(require_same_origin)],
    )
    app.state.settings = settings
    app.state.started = time.monotonic()  # for the console's Server page
    if settings.google_url:
        log.warning(
            "sign-in trusts a stand-in Google at %s (TAZKO_GOOGLE_URL)", settings.google_url
        )
    app.state.identity_provider = GoogleProvider(
        settings.google_client_id,
        settings.google_client_secret.get_secret_value(),
        base_url=settings.google_url,
    )

    # CORS for exactly one origin, with cookies. Other origins get no CORS
    # headers at all. CORS only tells browsers what they may read; the server
    # still checks Origin on every write (the app dependency above).
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.web_origin],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["content-type"],
    )
    errors.install(app)

    app.include_router(health.router)
    app.include_router(auth.router)  # /auth/... and /api/me
    # Imported as modules: core/deps.py imports the orgs service, so the orgs
    # package cannot import its router when it is first loaded.
    app.include_router(orgs_router.router)  # /api/orgs, members
    app.include_router(invites_router.router)  # /api/orgs/{slug}/invites
    app.include_router(admin_router.router)  # /admin/api
    app.include_router(projects_router.router)  # /api/orgs/{slug}/projects
    app.include_router(boards_router.router)  # .../projects/{id}/boards
    app.include_router(boards_router.starred_router)  # /api/orgs/{slug}/starred-boards
    app.include_router(cards_router.router)  # .../boards/{id}/lists and /cards
    app.include_router(labels_router.router)  # .../boards/{id}/labels
    app.include_router(comments_router.router)  # .../cards/{id}/comments, .../comments/{id}
    app.include_router(checklists_router.router)  # .../cards/{id}/checklists, .../checklist-items
    app.include_router(activity_router.router)  # .../boards/{id}/activity, .../cards/{id}/activity
    return app
