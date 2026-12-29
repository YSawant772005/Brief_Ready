"""Serves the built frontend, falling back to index.html for client-side routes."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse


def install_frontend(app: FastAPI, dist: Path) -> None:
    root = dist.resolve()

    async def serve(path: str) -> FileResponse:
        if path == "api" or path.startswith("api/"):
            raise HTTPException(404, "Not found.")
        target = root / path
        try:
            target = target.resolve()
            is_file = target.is_relative_to(root) and target.is_file()
        except (OSError, ValueError):
            is_file = False
        if is_file and target.name != "index.html":
            asset = target.is_relative_to(root / "assets")
            cache = "public, max-age=31536000, immutable" if asset else "no-cache"
            return FileResponse(target, headers={"Cache-Control": cache})
        index = root / "index.html"
        if path.startswith("assets/") or not index.is_file():
            raise HTTPException(404, "Not found.")
        return FileResponse(index, headers={"Cache-Control": "no-cache"})

    app.add_api_route("/{path:path}", serve, methods=["GET", "HEAD"], include_in_schema=False)
