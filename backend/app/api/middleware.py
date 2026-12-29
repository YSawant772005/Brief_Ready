"""Request id, body limit, origin check, security headers, request log and last-resort errors."""

import time
import traceback
import uuid
from urllib.parse import urlsplit

import structlog
from starlette.datastructures import Headers, MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.api.errors import error_response

log = structlog.get_logger()

MAX_BODY_BYTES = 64 * 1024
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
DEV_ORIGINS = {"localhost:5173", "127.0.0.1:5173"}

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin",
}
# Inline style attributes are needed by the positioning in the UI primitives.
CONTENT_SECURITY_POLICY = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; "
    "base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
)


class AppMiddleware:
    def __init__(self, app: ASGIApp, *, production: bool) -> None:
        self.app = app
        self.production = production

    def _origin_allowed(self, headers: Headers) -> bool:
        origin = headers.get("origin")
        if origin is None:
            return True
        # Hosts only: behind the proxy the scheme the app sees differs from the browser's.
        host = urlsplit(origin).netloc.lower()
        if host and host == headers.get("host", "").lower():
            return True
        return not self.production and host in DEV_ORIGINS

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        request_id = uuid.uuid4().hex
        scope.setdefault("state", {})["request_id"] = request_id
        headers = Headers(scope=scope)
        path: str = scope["path"]
        started = time.monotonic()
        status = 0

        async def send_with_headers(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                out = MutableHeaders(scope=message)
                out["X-Request-ID"] = request_id
                for name, value in SECURITY_HEADERS.items():
                    out[name] = value
                if not path.startswith("/api/docs"):
                    out["Content-Security-Policy"] = CONTENT_SECURITY_POLICY
                if self.production:
                    out["Strict-Transport-Security"] = "max-age=31536000"
                if path.startswith("/api/"):
                    out["Cache-Control"] = "no-store"
            await send(message)

        async def reject(code_status: int, code: str, message: str) -> None:
            response = error_response(request_id, code_status, code, message)
            await response(scope, receive, send_with_headers)

        try:
            if scope["method"] in UNSAFE_METHODS:
                if not self._origin_allowed(headers):
                    await reject(400, "ORIGIN_NOT_ALLOWED", "This request came from another site.")
                    return
                body = await _read_body(headers, receive)
                if body is None:
                    await reject(413, "BODY_TOO_LARGE", "The request is too large.")
                    return
                receive = _replay(body, receive)
            await self.app(scope, receive, send_with_headers)
        except Exception as error:
            frame = traceback.extract_tb(error.__traceback__)[-1]
            log.error(
                "unhandled_error",
                request_id=request_id,
                error=type(error).__name__,
                where=f"{frame.filename}:{frame.lineno}",
            )
            if status:
                raise
            await reject(500, "INTERNAL_ERROR", "Something went wrong. Please try again.")
        finally:
            if path.startswith("/api/"):
                log.info(
                    "request",
                    request_id=request_id,
                    method=scope["method"],
                    path=path,
                    status=status,
                    ms=round((time.monotonic() - started) * 1000),
                )


async def _read_body(headers: Headers, receive: Receive) -> bytes | None:
    declared = headers.get("content-length", "")
    if declared.isdigit() and int(declared) > MAX_BODY_BYTES:
        return None
    body = bytearray()
    while True:
        message = await receive()
        body += message.get("body", b"")
        if len(body) > MAX_BODY_BYTES:
            return None
        if not message.get("more_body", False):
            return bytes(body)


def _replay(body: bytes, receive: Receive) -> Receive:
    sent = False

    async def replay() -> Message:
        nonlocal sent
        if sent:
            return await receive()
        sent = True
        return {"type": "http.request", "body": body, "more_body": False}

    return replay
