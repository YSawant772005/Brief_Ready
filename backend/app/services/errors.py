from typing import Any


class AppError(Exception):
    def __init__(
        self,
        status: int,
        code: str,
        message: str,
        *,
        field: str | None = None,
        headers: dict[str, str] | None = None,
        extra: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(code)
        self.status = status
        self.code = code
        self.message = message
        self.field = field
        self.headers = headers
        self.extra = extra


def not_found() -> AppError:
    return AppError(404, "NOT_FOUND", "That item does not exist or is no longer available.")


def run_active() -> AppError:
    return AppError(409, "RUN_ACTIVE", "The analysis is still running.")
