"""Database session, anonymous workspace cookie and caller address."""

import hashlib
import hmac
import secrets
from collections.abc import AsyncIterator
from datetime import timedelta
from typing import Annotated

from fastapi import Depends, Request, Response
from itsdangerous import BadSignature, Signer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Workspace, utcnow
from app.services.errors import not_found
from app.services.runs import AppContext

COOKIE_NAME = "br_workspace"
COOKIE_MAX_AGE = 365 * 24 * 3600


def get_context(request: Request) -> AppContext:
    context: AppContext = request.app.state.context
    return context


Context = Annotated[AppContext, Depends(get_context)]


async def get_session(context: Context) -> AsyncIterator[AsyncSession]:
    async with context.db.session() as session:
        yield session


Session = Annotated[AsyncSession, Depends(get_session)]


def _signer(context: AppContext) -> Signer:
    return Signer(context.settings.cookie_secret.get_secret_value(), salt="workspace")


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def _from_cookie(
    request: Request, context: AppContext, session: AsyncSession
) -> Workspace | None:
    signed = request.cookies.get(COOKIE_NAME)
    if not signed:
        return None
    try:
        token = _signer(context).unsign(signed).decode()
    except (BadSignature, UnicodeDecodeError):
        return None
    workspace = await session.scalar(select(Workspace).where(Workspace.token_hash == _hash(token)))
    if workspace and utcnow() - workspace.last_seen_at > timedelta(hours=1):
        workspace.last_seen_at = utcnow()
        await session.commit()
    return workspace


async def existing_workspace(request: Request, context: Context, session: Session) -> str:
    workspace = await _from_cookie(request, context, session)
    if workspace is None:
        raise not_found()
    return workspace.id


async def ensure_workspace(
    request: Request, response: Response, context: Context, session: Session
) -> str:
    workspace = await _from_cookie(request, context, session)
    if workspace is None:
        token = secrets.token_urlsafe(32)
        workspace = Workspace(token_hash=_hash(token))
        session.add(workspace)
        await session.commit()
        response.set_cookie(
            COOKIE_NAME,
            _signer(context).sign(token).decode(),
            max_age=COOKIE_MAX_AGE,
            httponly=True,
            samesite="lax",
            secure=context.settings.is_production,
        )
    return workspace.id


def address_hash(request: Request, context: Context) -> str | None:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    address = forwarded or (request.client.host if request.client else "")
    if not address:
        return None
    key = context.settings.cookie_secret.get_secret_value().encode()
    return hmac.new(key, address.encode(), hashlib.sha256).hexdigest()


WorkspaceId = Annotated[str, Depends(existing_workspace)]
NewWorkspaceId = Annotated[str, Depends(ensure_workspace)]
AddressHash = Annotated[str | None, Depends(address_hash)]
