"""The one error shape."""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import InterfaceError, OperationalError
from starlette.exceptions import HTTPException

from app.services.errors import AppError


def error_response(
    request_id: str,
    status: int,
    code: str,
    message: str,
    *,
    field: str | None = None,
    headers: dict[str, str] | None = None,
    extra: dict[str, Any] | None = None,
) -> JSONResponse:
    error = {"code": code, "message": message, "field": field, "request_id": request_id}
    return JSONResponse({"error": error, **(extra or {})}, status_code=status, headers=headers)


def _request_id(request: Request) -> str:
    return str(getattr(request.state, "request_id", ""))


async def _app_error(request: Request, error: Exception) -> JSONResponse:
    assert isinstance(error, AppError)
    return error_response(
        _request_id(request),
        error.status,
        error.code,
        error.message,
        field=error.field,
        headers=error.headers,
        extra=error.extra,
    )


async def _validation_error(request: Request, error: Exception) -> JSONResponse:
    assert isinstance(error, RequestValidationError)
    first = error.errors()[0]
    names = [part for part in first["loc"][1:] if isinstance(part, str)]
    field = names[-1] if names else None
    message = f"Check the value of {field}." if field else "The request is not valid."
    return error_response(_request_id(request), 422, "VALIDATION_ERROR", message, field=field)


async def _http_error(request: Request, error: Exception) -> JSONResponse:
    assert isinstance(error, HTTPException)
    codes = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}
    code = codes.get(error.status_code, "REQUEST_ERROR")
    return error_response(
        _request_id(request),
        error.status_code,
        code,
        str(error.detail),
        headers=dict(error.headers) if error.headers else None,
    )


async def _database_error(request: Request, _error: Exception) -> JSONResponse:
    return error_response(
        _request_id(request),
        503,
        "DATABASE_UNAVAILABLE",
        "The database cannot be reached. Please try again in a moment.",
    )


def install_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, _app_error)
    app.add_exception_handler(RequestValidationError, _validation_error)
    app.add_exception_handler(HTTPException, _http_error)
    app.add_exception_handler(OperationalError, _database_error)
    app.add_exception_handler(InterfaceError, _database_error)
