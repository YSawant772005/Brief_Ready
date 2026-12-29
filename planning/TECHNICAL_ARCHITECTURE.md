# Technical Architecture

One application, one database, one main external service. Reasons for each choice are in the [decision log](../context/TECHNICAL_DECISION_LOG.md).

## High-level view

```mermaid
flowchart LR
    U[Browser<br/>React app] -->|HTTPS, JSON| API
    subgraph S[One Docker image on Render]
        API[FastAPI] --> P[Analysis pipeline]
        P --> G[(Decision graph<br/>YAML in memory)]
        API --> ST[Built React files]
    end
    API --> DB[(PostgreSQL<br/>Neon)]
    P --> DB
    P -->|extract| Q[Groq<br/>Qwen3.8-27B]
    P -->|check support| G1[Groq<br/>GPT-OSS 120B]
    P -->|check conflicts| G2[Groq<br/>GPT-OSS 20B]
```

## Components

```mermaid
flowchart TB
    subgraph API[api: HTTP only]
        R1[projects] 
        R2[items]
        R3[questions]
        R4[exports]
        R5[health]
    end
    subgraph SV[services: use cases]
        S1[project service]
        S2[review service]
        S3[brief builder]
        S4[limits]
    end
    subgraph PL[pipeline: analysis]
        P0[runner] --> P1[lexicon]
        P0 --> P2[extract]
        P0 --> P3[evidence]
        P0 --> P4[support]
        P0 --> P5[conflicts]
        P0 --> P6[status]
        P0 --> P7[discover]
        P0 --> P8[rank]
    end
    subgraph SH[shared]
        L[llm client]
        K[knowledge loader]
        M[models and db]
    end
    API --> SV
    SV --> PL
    P2 & P4 & P5 --> L
    P1 & P7 & P8 --> K
    SV --> M
```

**Dependency rule.** Calls go downward only: `api` to `services` to `pipeline` to shared modules. Pipeline steps are plain functions that take and return Pydantic objects, and **do not touch the database**. Only the runner saves. This makes each step testable alone.

## Folder structure

```text
Brief_Ready/
├── backend/
│   ├── app/
│   │   ├── main.py, config.py, db.py, logging.py
│   │   ├── api/          projects, items, questions, exports, health, errors, deps
│   │   ├── services/     projects, review, brief, limits
│   │   ├── schemas/      enums, llm, pipeline, api
│   │   ├── models/       SQLAlchemy tables
│   │   ├── pipeline/     runner, lexicon, extract, evidence, support,
│   │   │                 conflicts, status, discover, rank
│   │   ├── llm/          client.py, prompts/*.md
│   │   └── knowledge/    decision_graph.yaml, vague_terms.yaml, loader.py, graph.py
│   ├── migrations/
│   └── tests/            unit, contract, integration
├── eval/                 cases, run_eval.py, baseline.py, results
├── frontend/
│   ├── src/              api, routes, features, components, lib, styles
│   └── e2e/
├── context/  planning/  docs/
├── Dockerfile  docker-compose.yml  .env.example
└── README.md
```

## Data flow

```mermaid
sequenceDiagram
    actor U as User
    participant W as React
    participant A as FastAPI
    participant D as PostgreSQL
    participant P as Pipeline
    participant M as Qwen
    U->>W: Paste request
    W->>A: POST /projects
    A->>D: Save request and queued run
    A-->>W: 202 with project id
    A->>P: Start background task
    P->>M: Extract claims
    P->>P: Locate quotes
    par
        P->>M: Check support
    and
        P->>M: Check conflicts
    end
    P->>P: Status, missing decisions, ranking
    P->>D: Save results in one transaction
    loop About every 1.5 seconds
        W->>A: GET /projects/{id}/run
        A-->>W: Current stage
    end
    W->>A: GET /projects/{id}
    A-->>W: Full review
```

## Analysis pipeline

```mermaid
flowchart TD
    A[Request, stored untouched] --> B[1. Find vague terms]
    B --> C[2. Extract claims<br/>model call 1]
    C --> D{3. Quote found?}
    D -->|no| X[Blocked claim]
    D -->|yes| E[4. Check support<br/>model call 2]
    D -->|yes| F[5. Check conflicts<br/>model call 3]
    E --> G[6. Status rules]
    F --> G
    G -->|not supported| X
    G --> H[Confirmed and Unclear items]
    H --> I[7. Discover missing decisions]
    I --> J[8. Rank questions]
    J --> K[Review, brief, checklist, questions]
    C -. model unavailable .-> L[Limited mode:<br/>vague terms and decisions only]
    L --> I
```

Prompts, rules and formulas are in [AI and NLP strategy](AI_NLP_STRATEGY.md).

### Run states

| State | Shown to the user |
|---|---|
| `queued` | Starting |
| `extracting` | Reading the request |
| `verifying` | Checking every quote |
| `discovering` | Looking for missing decisions |
| `done` | Review opens |
| `done_limited` | Review opens with a clear notice |
| `failed` | Reason and a retry button |

A run with no progress for 150 seconds is treated as `failed` the next time it is read. This covers a server restart.

### Time limits and retries

| Situation | Response |
|---|---|
| One model call | 45-second limit |
| Timeout or server error | Retry once, then switch to the fallback model |
| Rate limit | Switch model at once, then wait up to 45 seconds if needed |
| Invalid structure | Retry once with the validation error, then switch to the fallback |
| Extraction fails on both models | Limited mode |
| Support check fails | Items cannot be Confirmed unless their statement uses only words from the quote |
| Conflict check fails | Use code-found pairs only, all treated as conflicts, with a notice |
| Whole run | 150-second limit, not counting time in the queue, then limited mode |

## Backend

| Topic | Decision |
|---|---|
| Framework | FastAPI, with one Uvicorn process |
| Validation | Pydantic v2 at every boundary, with unknown fields rejected |
| Database access | SQLAlchemy 2 async with psycopg 3, and Alembic migrations |
| Model client | The `openai` Python library, which works with both hosts through a base URL |
| Configuration | Environment variables, checked at startup |
| Errors | One error shape, defined in the [API specification](API_SPECIFICATION.md#errors) |
| Logging | Structured JSON with request id, run id, stage, duration, token counts and model. **Never request text, quotes or prompts.** |

## Frontend

| Topic | Decision |
|---|---|
| Framework | React and TypeScript, built with Vite |
| Routes | `/`, `/projects`, `/p/:id/review`, `/p/:id/questions`, `/p/:id/brief` |
| Server data | TanStack Query holds all of it. No global store. |
| Local state | Selected item, open panels and unsaved text, in React state |
| Types | Generated from the OpenAPI schema, never written by hand |
| Styling | Tailwind CSS with the tokens in [UI and UX design](UI_UX_DESIGN.md) |
| Behaviour | Radix primitives for dialogs, tabs, menus and tooltips |
| Saving | On leaving a field, with visible "Saved" state and undo for dismissals |

```text
src/features/
├── intake/      paste box, samples, privacy note
├── progress/    stage list
├── review/      source text, item list, item card, blocked panel, conflict card
├── questions/   ranked list, reason, copy
├── brief/       sections, checklist, copy
└── projects/    saved list, delete
```

**Highlighting.** The server sends positions in code points. `lib/textRanges.ts` is the only place that converts them and splits text into segments. Text is always rendered as text, never as HTML.

## Deployment

```mermaid
flowchart LR
    GH[GitHub] -->|push to main| CI[GitHub Actions<br/>lint, types, tests, build]
    CI -->|pass| RD[Render<br/>Docker web service]
    RD --> NE[(Neon PostgreSQL)]
    RD --> GQ[Groq]
```

| Stage | Setup |
|---|---|
| Local | Vite dev server, FastAPI, and PostgreSQL in Docker |
| Hosted | Render free and Neon free |
| Judging | The same. The first visit after 15 idle minutes waits about a minute, and the page explains it. |

Put Render and Neon in the same or neighbouring regions. Neon also sleeps when idle, so the first query after a pause is slower.

### Environment variables

`DATABASE_URL`, `COOKIE_SECRET`, `GROQ_API_KEY`, `RUNS_PER_HOUR`, `RUNS_PER_HOUR_PER_ADDRESS`, `DAILY_RUN_LIMIT`, `RETENTION_DAYS`, `APP_ENV`.

Keys exist only on the server. `.env` is ignored by Git, and `.env.example` holds names without values.

## Security and privacy

| Risk | Protection |
|---|---|
| Script in pasted text | Render as text only, plus a Content Security Policy |
| Instructions hidden in a request | Request is marked as data; the model has no tools; output must match a schema; false claims still face the evidence checks |
| Reading another person's project | Random ids, and every query filters by workspace. A wrong workspace gets 404. |
| Stolen session | Signed, `HttpOnly`, `Secure`, `SameSite=Lax` cookie |
| Requests forged by other sites | `SameSite` cookie, JSON-only bodies, and an `Origin` check on changes |
| Cost abuse | 10 analyses an hour per workspace, 20 per address, and a daily total. Counted in the database. |
| Oversized input | 6,000 characters, checked on both sides and by a body-size limit |
| Key exposure | Server only, with a secret scan in CI and a spending limit set at the provider |
| Client data kept too long | 30-day expiry, and delete now for a project or the whole workspace |
| Provider keeps data | Groq does not retain inference data by default. Switch on zero data retention as well. |

**Groq retention.** Groq says it does not keep inference data by default, but may log it for up to 30 days when investigating faults or abuse. Zero retention can be switched on in its data controls. Do that before launch.

**On the page.** Beside the paste box: "Your text is sent to Groq, which runs the open models that analyse it, and is deleted from BriefReady after 30 days. Remove passwords and personal details first."

**Addresses.** Store only a keyed hash of an IP address, and only for rate limits. Delete it after 24 hours.

## Capacity

Built for a competition and early users, not large scale. One process can hold several runs at once, because most of the time is spent waiting for the model. Beyond that, the first step is a separate worker with a job queue in PostgreSQL. Do not build it now.
