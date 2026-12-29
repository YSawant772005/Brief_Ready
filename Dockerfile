# syntax=docker/dockerfile:1

# Stage 1: build the React interface with Vite.
FROM node:24-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Stage 2: FastAPI serves both the API and the built interface.
FROM python:3.11-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app/backend
RUN useradd --create-home --uid 10001 app \
    && mkdir -p /app/frontend \
    && chown -R app:app /app
COPY --chown=app:app backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=app:app backend/app ./app
COPY --chown=app:app backend/pyproject.toml ./
COPY --from=web --chown=app:app /web/dist /app/frontend/dist

USER app
ENV FRONTEND_DIST=/app/frontend/dist \
    PORT=8000
EXPOSE 8000

# One worker on purpose: the queue and the rate limits live in this process.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
