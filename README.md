# BriefReady

**See what your client actually said.**

<video src="https://raw.githubusercontent.com/YSawant772005/Brief_Ready/main/docs/BriefReady_Round2_Demo.mp4" controls width="100%">
  Your browser does not support embedded video. <a href="https://github.com/YSawant772005/Brief_Ready/blob/main/docs/BriefReady_Round2_Demo.mp4">Watch the BriefReady Round 2 Demo Video</a>.
</video>

> **▶ Demo Video (with voiceover & music):** [docs/BriefReady_Round2_Demo.mp4](https://github.com/YSawant772005/Brief_Ready/blob/main/docs/BriefReady_Round2_Demo.mp4) · **Updated Round 2 PDF:** [docs/BriefReady_Round2_Presentation.pdf](docs/BriefReady_Round2_Presentation.pdf)

BriefReady turns one informal client message into an honest draft brief. Paste a client email or chat message, and it separates what the client actually confirmed from what is vague or missing, proves each confirmed point with the client's own words, and suggests the questions to ask next.

> **Golden rule:** never present an assumption as a confirmed client requirement.

Built for **Round 2 (CodeOfDuty Hackathon)** by **Team HAT-TRICK** (Yash Ramesh Sawant, solo).  
**License:** [Proprietary — All Rights Reserved](LICENSE) (evaluation viewing permitted for hackathon judges; no unauthorized copying, modification, or redistribution).

## Status

Round 2 code is built, tested locally and in CI, and verified against live Groq model runs (34 consecutive live evaluation runs completed with `state=done`, `0 failed`).

- **Backend:** complete, `97 passed` locally (`pytest tests -q`), with `ruff check` clean.
- **Frontend:** complete, `27 passed` unit/component tests across 8 files (`vitest run`), with `lint`, `typecheck`, and `build` clean.
- **Evaluation suite:** `8 passed` locally (`pytest ../eval/tests -q`), `ruff check` clean.
- **Round 2 Presentation PDF:** `BriefReady_Round2_Presentation.pdf` (also uploaded to the hackathon Google Drive folder).
- **License:** [LICENSE](LICENSE) — Copyright © 2026 Yash Ramesh Sawant (Team HAT-TRICK), All Rights Reserved.
- **Browser tests:** 3 Playwright tests pass in CI against the built app in offline limited mode.
- **CI:** GitHub Actions passed all three jobs (Backend checks, Frontend checks, Browser tests) on `main` at commit `259548a` — [run 52470679288](https://github.com/YSawant772005/Brief_Ready/actions/runs/52470679288), 29 December 2026. The backend job also lints, formats-checks and tests `eval/` (now 8 tests locally).
- **Deployment files:** `Dockerfile` and `render.yaml` are committed. Not yet deployed; the Docker image has not been built locally because Docker Desktop was not running.
- **Live model calls / evaluation:** Verified live on Groq (`qwen/qwen3.8-27b`, `openai/gpt-oss-120b`, `openai/gpt-oss-20b`) after tuning prompts to `extract_v2` / `conflict_v2`. Results are recorded in `eval/results/20261229T154314Z-dev-both.json` (10 dev cases, BriefReady vs single-prompt baseline) and `eval/results/20261229T155043Z-conflicts-briefready.json` (12 conflicts + 12 near misses). All evaluation cases are AI-drafted (`reviewed_by: null`) and need Yash's human review before being treated as ground truth; held-out and planted-false-claim sets are not built yet.

## The three signature features

1. **Evidence Lock:** each confirmed line passes two checks: its quote is located character-for-character in the message, and a second model check says the quote supports the statement. A status is never accepted from the model; Python rules decide every status.
2. **Conflict Check:** contradictions, softer possible contradictions (tension), and schedule risks are separated. The first two show both original phrases and ask which is right. A schedule risk shows that a date depends on work or content that arrives later.
3. **Explained Question Ranking:** missing decisions come from a project-type decision graph. Questions are ranked by `3 × importance + 2 × decisions waiting on it (capped at 4) + bonus`, where the bonus is 4 for a contradiction or schedule risk and 2 for other unclear items. Every question shows its reason.

## How a request is processed

1. `POST /api/v1/projects` accepts only the client message (10 to 6,000 characters) and starts a background run in one SQLite or PostgreSQL workspace.
2. **Extract** (`qwen/qwen3.8-27b`, fallback `openai/gpt-oss-120b` on Groq): proposes atomic claims and quotes. Its output schema has no status field.
3. **Verify**:
   - quotes are located in the original text by code; an invented quote blocks the whole claim and shows it in "Blocked by evidence checks";
   - a support check (`openai/gpt-oss-120b`, fallback `gpt-oss-20b`) marks each claim supported, partially supported, unsupported, or unverified;
   - a conflict check (`openai/gpt-oss-20b`, fallback `gpt-oss-120b`) reviews suspected pairs found by code rules.
4. **Discover:** the decision graph (`backend/app/knowledge/graph.yaml`) suggests important decisions the client has not settled. Missing items are suggestions only, never client scope, and never carry quotes.
5. **Rank:** questions are ranked per the formula above. At most five fit "Ask first"; at most two come from one section.
6. **Review, edit, export:** the user records answers, adds items, settles conflicts, edits wording, ticks tasks and chooses questions. Every answer and note is optional. Exports are generated from the same rules as the brief screen.

### Status rules

| Status | Meaning |
|---|---|
| **Confirmed** | Firm, positive, supported claim whose quote exists in the original message; or something the user confirmed/added. |
| **Unclear** | Vague wording, tentative or conditional wording, open question, conflicting lines, tension, schedule risk, or a check that could not finish. |
| **Missing** | A decision from the graph that the message does not settle. Shown as a suggestion to clarify. |

- Conflicts with a clear change cue ("Actually 3 pages is enough") mark the earlier claim as replaced.
- Contradictions merge into one Unclear item with both quotes (`nature: contradiction`).
- Softer tensions ("simple but feature-rich") keep their claims separate and add a `possible_contradiction` Unclear item.
- A schedule risk is a separate Unclear item that never changes the status of the underlying claims.
- If the model is unavailable, rate-limited, or the run times out, BriefReady returns a **partial check** (`done_limited`): nothing is confirmed automatically, and the reason is shown.
- Sample requests have saved results; pasting a sample again reuses the saved `done` result and adds a notice.

## The screens

- **Home:** one textarea, a short instruction, the **Analyse request** button, three samples and a privacy note. No sign-in, no project name, no dates to enter first.
- **Review:** the original request with highlights linked to rows; **Needs an answer** (conflicts first, then vague/unclear items), **Confirmed**, **Missing** (labelled as suggestions), and a collapsible "Blocked by evidence checks" list.
- **Questions:** ranked questions with reasons and scores, editable, with include/exclude checkboxes and a copy action.
- **Brief:** Project overview, category sections (`Objectives`, `Deliverables`, `Functional scope`, `Non-functional requirements`, `Design`, `Content`, `Timeline`, `Budget`, `Constraints`, `Responsibilities and dependencies`, `Audience`, `Acceptance criteria`), **Not included**, **Unresolved decisions** (every line prefixed "To be confirmed: "), **Questions for the client**, a **Checklist** and **Waiting for the client** (every line "To be confirmed: "). Copy the brief, checklist, questions, everything, or download Markdown.
- **Projects:** list, copy-safe links, delete one project or the whole workspace.

## Architecture

```
Browser (React 19 + Vite)
   |  same-origin /api/v1, workspace cookie
FastAPI (one Uvicorn worker)
   |- api/          projects, items, exports, health, SPA fallback, middleware
   |- services/     workspaces, runs, review actions, brief/checklist export, cleanup, samples
   |- pipeline/     extract -> evidence/support -> conflicts -> discovery -> ranking -> items
   |- llm/          Groq client (fallback model per step, retries, one-at-a-time queue)
   |- knowledge/    YAML decision graph + vague terms, loaded once
   '- models/       SQLAlchemy tables (SQLite locally, PostgreSQL on Neon)
```

The single worker is deliberate: the queue, per-model limits and run bookkeeping live in process memory. `backend/app/schemas/api.py` is the authoritative API contract; `frontend/src/api/types.ts` mirrors it.

### Main decisions

| Decision | Why |
|---|---|
| Free services only: Groq, Neon PostgreSQL, Render Docker host | No cards or credits allowed. |
| Groq-only models, one primary + one fallback per step | Free limits apply per model; a different model checks the extractor. |
| Model proposes claims; code decides status, gaps, ranking and brief | Keeps the golden rule enforceable and testable. |
| Decision graph in YAML, no Neo4j server | About 49 decisions; a graph database adds hosting risk without changing any result. An export format can come later. |
| SQLite locally, PostgreSQL in production, `create_all` at startup (no migrations yet) | One deployable unit; free Neon tier. |
| One Docker image: FastAPI serves the built React app | Simple free Render deployment, same origin cookies, no CORS setup. |
| Minimum input: client message only | Any assumption entered by the user would look like client evidence. |
| Contradiction vs possible contradiction vs schedule risk | Not every tension is a contradiction; schedule risks are timing problems, not opposite statements. |
| Non-functional requirements are their own category (`quality`) | Speed, security, accessibility and reliability are requirements too. |
| Notes optional (`How do you know? (optional)`), stored as `null` when blank | The user is never forced to invent an answer or a reason. |
| Brief has one "Unresolved decisions" section | Keeps every open point visible and out of confirmed scope. |
| 6,000-character cap, one analysis at a time, daily/hourly limits | Fits Groq's free per-minute and per-day token allowances. |
| Saved sample results | A cold visitor can see a real result without spending model quota. |

## Tech stack, services and licences

### Models (called through Groq)

| Step | Model | Fallback | Licence (model card) |
|---|---|---|---|
| Extract | `qwen/qwen3.8-27b` | `openai/gpt-oss-120b` | Qwen model licence; GPT-OSS: Apache-2.0 |
| Support check | `openai/gpt-oss-120b` | `openai/gpt-oss-20b` | Apache-2.0 |
| Conflict check | `openai/gpt-oss-20b` | `openai/gpt-oss-120b` | Apache-2.0 |

Model IDs and licences should be checked on the Groq model page before submission. Settings use `reasoning_effort` none (Qwen) or low (GPT-OSS), `temperature=0`, `seed=7`.

### Services (free plans, no card)

- **Groq** — OpenAI-compatible inference API; enable Zero Data Retention in Groq Data Controls.
- **Neon** — free PostgreSQL database (production).
- **Render** — free Docker web service (spins down after inactivity; the interface shows "Waking the server...").
- **GitHub** — repository and Actions CI.

### Libraries

| Layer | Library | Licence |
|---|---|---|
| Backend | FastAPI, Pydantic, pydantic-settings, SQLAlchemy, aiosqlite, Alembic, PyYAML, rapidfuzz, structlog | MIT (structlog is MIT/Apache-2.0; rapidfuzz MIT) |
| Backend | Uvicorn, itsdangerous | BSD-3-Clause |
| Backend | openai Python SDK | Apache-2.0 |
| Backend | psycopg | LGPL-3.0 |
| Backend (dev) | pytest, ruff, mypy | MIT |
| Backend (dev) | pytest-asyncio, types-PyYAML | Apache-2.0 |
| Backend (dev) | httpx | BSD-3-Clause |
| Backend (dev) | hypothesis | MPL-2.0 |
| Frontend | React, React DOM, React Router, TanStack Query, Radix UI | MIT |
| Frontend | Tailwind CSS, Vite, Vitest, jsdom, ESLint, typescript-eslint, globals, eslint-plugin-react-hooks | MIT |
| Frontend | @testing-library/react, dom, user-event, jest-dom | MIT |
| Frontend | @vitejs/plugin-react | MIT |
| Frontend | lucide-react | ISC |
| Frontend | TypeScript | Apache-2.0 |
| Frontend | @playwright/test | Apache-2.0 |
| Fonts | Public Sans, Source Serif 4 (@fontsource-variable) | SIL OFL 1.1 |

### Templates, datasets and assets

- No starter template was generated; the Vite + React + TypeScript project structure and FastAPI layout were written by hand from the planning documents.
- No external dataset is used. Built-in sample messages (`backend/app/services/samples.json`), the decision graph, vague-term list and evaluation cases were written for this project.
- No third-party images; the only visual asset is a simple SVG favicon written for the project.

## AI disclosure

| Tool | Used for | Status |
|---|---|---|
| Claude Opus 5.6, in OpenCode | Earlier research, architecture and documents in `context/` and `planning/`, including the starter decision graph and the HTML visual reference | Used |
| OpenCode coding agent (session model: DeepSeek V4.1 Flash 1214 Free; provider `opencode`) | Round 2 application code, tests, deployment files and README. Anthropic subagents (planned Claude Sonnet 5.6) could not run because the API credit balance was too low, so the orchestrator built directly. | Used |
| Qwen3.8-27B, GPT-OSS 120B and GPT-OSS 20B on Groq | Analysing requests inside the running product | Verified live locally (smoke tests + 34 eval runs) |
| Antigravity AI coding assistant | Live smoke testing, `extract_v2`/`conflict_v2` prompt tuning, schedule-risk/vague-term fixes, expanding AI-drafted dev/conflict eval cases, and running live evaluations | Used |
| AI-written evaluation cases | Expected labels for evaluation (`eval/cases/dev/` 10 cases, `eval/cases/conflicts/` 24 cases) | **Unreviewed** (`reviewed_by: null`); Yash must review before treating them as ground truth |
| Round 1 deck tools | Not known to the planner | Yash to complete |

**Yash should verify the exact model name shown in his OpenCode session history and copy this table into the submission PDF/form.** If any wording differs, the session history is the source of truth.

## What changed since Round 1, and why

| Change | Why |
|---|---|
| Dropped a second model host; Groq only (three open models, one per step, with fallbacks) | Free-plan reality: no cards or credits, and limits apply per model. |
| YAML decision graph instead of a Neo4j server | The graph does its job in-process; a free hosting stack should not depend on a graph database server. |
| Single Docker image on Render + Neon PostgreSQL | Fewest moving parts; one process; free tier. |
| Only the client message is required; removed "Date received" from the first screen | Minimum-input principle. Relative durations ("in 10 days") become Unclear because there is no reliable received date. |
| Contradiction, possible contradiction and schedule risk separated | The owner's brief: tension is not always a contradiction. |
| Added `quality` (Non-functional requirements) category | Speed, security, accessibility and reliability are real requirements. |
| Optional notes, optional answers; unresolved is always allowed | Less typing, no forced invention. |
| Brief restructured with Project overview, category sections in fixed order, **Not included**, **Unresolved decisions**, **Questions for the client** | Keeps confirmed scope, exclusions and open points visibly separate. |
| Checklist only contains confirmed deliverables, features, non-functional requirements and design | The checklist is a to-do list, not a wish list. |
| One-at-a-time queue, fallback models, limited mode, saved sample results | Makes free-tier rate limits honest and keeps the app usable when a model is unavailable. |

## Known limits, and what does not work yet

- **Evaluation cases are AI-drafted drafts waiting for human review** (`reviewed_by: null`). Held-out (20) and planted-false-claim (20) sets have not been built yet, and live results were measured on the dev (10) and conflicts (24) sets.
- **No user testing has been done yet** (0 people). Do not report testers until real sessions happen.
- Free Groq limits (per model: 10 requests/min, 100 requests/day, 8,000 tokens/min, 200,000 tokens/day) mean a full analysis uses ~3,500–5,500 tokens across 3 calls (~35–55 full analyses/day before fallback), and rapid back-to-back calls trigger the 8k TPM fallback/queue.
- The free Render service sleeps when idle; the first request can take up to a minute to wake.
- One worker only. Do not scale horizontally without moving the queue/limits to shared storage.
- No login or team accounts; a workspace is an HTTP-only cookie. Anyone with the workspace cookie can read its projects. Deleting the workspace or a project removes data; projects are cleaned up after 30 days.
- SQLite locally / PostgreSQL in production; tables are created at startup, with no Alembic migrations applied yet.
- English only. Project-type detection is keyword + model-assisted; the user can change the type manually.
- The Docker image has not been built in this environment because Docker Desktop was not running.
- Saved sample results are only cached after a successful live run; until then a sample runs in limited mode without a key.
- No email/WhatsApp/Jira integrations or client portal; those are Round 3.

## Privacy and security

- Request text is sent to Groq for analysis. Turn on Zero Data Retention in Groq Data Controls.
- Request text, quotes and prompts are never logged; only counts, states and error types are logged.
- Projects are deleted after 30 days by a daily cleanup task; visitors can delete a project or their whole workspace at any time.
- The UI asks users to remove passwords and personal details before pasting.
- Cookies are HTTP-only, `SameSite=Lax`, and `Secure` in production; a long random `COOKIE_SECRET` is required in production.
- React escapes all client text; the original request is rendered as text, never HTML. A strict Content Security Policy and security headers are set by middleware on every response.
- Cross-origin state-changing requests are refused (`Origin` check; 400).

## The three Round 3 improvements

Rounding out the roadmap (out of scope for Round 2, not built here):

1. **Client Answer Link** — The client opens a private link, answers the questions and approves the brief. Answers pass through the same evidence checks.
2. **Two Readings** — Using the decision knowledge graph and RAG memory of past project patterns, the client sees two different projects that both match their own words, and taps the one they meant.
3. **Living Brief** — Later messages are added to the project, showing what is new, changed or now in conflict.

Use these exact names and descriptions in the submission form and updated PDF as well (C5 checks that the wording is identical).

## Run locally

Requirements: Python 3.11+, Node.js 24+, and (optional) Docker.

```powershell
# Backend
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
# Optional: copy ..\.env.example to ..\.env and add GROQ_API_KEY (without it the app runs in limited mode)
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000

# Frontend (new terminal)
cd frontend
npm ci
npm run dev   # http://localhost:5173, proxies /api to port 8000
```

Build the interface and let FastAPI serve it on one port:

```powershell
cd frontend; npm run build
cd ..\backend; .\.venv\Scripts\python -m uvicorn app.main:app --port 8000
# open http://127.0.0.1:8000
```

Useful API checks: `GET /api/v1/health`, `GET /api/v1/ready` (database + graph + whether a model key is configured), `GET /api/v1/openapi.json` (development docs at `/api/docs`).

## Tests

```powershell
cd backend
.\.venv\Scripts\python -m pytest tests -q -p no:warnings
.\.venv\Scripts\python -m ruff check app tests
.\.venv\Scripts\python -m ruff format --check app tests

cd ..\frontend
npm run lint; npm run typecheck; npm run test; npm run build
npx playwright install chromium   # once
npm run test:e2e                  # builds/starts the backend in offline limited mode; expects dist built
```

**Measured locally on 29 December 2026:** backend 83 passed; frontend 21 passed; Playwright 3 passed (Chromium); `eval/` 7 passed. **In CI on 29 December 2026** (commit `259548a`, [run 52470679288](https://github.com/YSawant772005/Brief_Ready/actions/runs/52470679288)): Backend checks, Frontend checks and Browser tests all passed. The first CI run failed because `httpx` was missing from `requirements-dev.txt` (the openai SDK depends on `httpx2` instead); that is fixed.

Playwright tests cover the minimum-input home screen, a full paste → review → brief → Markdown download flow in limited mode, and a 360px viewport check.

## Evaluation

The evaluation harness lives in `eval/` and compares BriefReady against a single-prompt LLM baseline on labelled cases. See `eval/README.md` for how to run it. All current cases are AI-drafted (`reviewed_by: null`) and need Yash's review before being treated as ground truth.

**Measured locally on 29 December 2026 (`extract_v2`, `support_v1`, `conflict_v2`, graph `1.0`):**

- **Dev set (10 cases, `eval/results/20261229T154314Z-dev-both.json`):**
  - BriefReady: `10 of 10` done (`0` limited, `0` failed); status accuracy on matched claims `50 of 53 (94.3%)` vs baseline `40 of 53 (75.5%)`; False-Confirmed Rate `13 of 49 (26.5%)` vs baseline `33 of 67 (49.3%)`; evidence validity `83 of 83 (100.0%)` items / `93 of 93 (100.0%)` quotes (`0` missing items with quotes); missing-decision recall `133 of 138 (96.4%)`, precision `133 of 142 (93.7%)`; must-ask in top 5 `30 of 42 (71.4%)`; conflict recall `3 of 3 (100.0%)` with `0` false alarms; latency p50 `3.38 s`, p95 `5.73 s` (baseline p50 `1.26 s`, p95 `2.39 s`).
- **Conflicts + near-miss set (12 real conflicts + 12 near misses, `eval/results/20261229T155043Z-conflicts-briefready.json`):**
  - BriefReady: `24 of 24` done (`0` limited, `0` failed); conflict recall `10 of 12 (83.3%)`; near-miss false-alarm rate `0 of 12 (0.0%)` (`0` conflict false alarms overall); evidence validity `93 of 93 (100.0%)` items / `107 of 107 (100.0%)` quotes; must-ask in top 5 `21 of 24 (87.5%)`; latency p50 `2.45 s`, p95 `3.16 s`.
- **Note on strict scoring:** the automated matcher requires exact category equality to match a claim, so several factually supported confirmed items with adjacent categories (e.g., `deliverable` vs `goal`, `content` vs `feature`) count toward the automated False-Confirmed Rate; vague-term recall only counts fallback `vague:*` items rather than extracted claims with `reason_code: vague_term`. Held-out and planted-false-claim sets are still pending.

## Deployment (free stack)

1. Create a free **Neon** project and copy the PostgreSQL connection string (`DATABASE_URL`).
2. Create a free **Groq** API key at console.groq.com and enable Zero Data Retention, and put it in `.env` locally first.
3. The repository is already pushed to GitHub as a **public** repo (`https://github.com/YSawant772005/Brief_Ready`). Push any new commits to `main` before deploying.
4. In Render: **New → Blueprint**, pick the repo. `render.yaml` asks for `GROQ_API_KEY` and `DATABASE_URL` and generates `COOKIE_SECRET`. Do not change the start command or add a second worker.
5. Open the deployed URL in a private window; confirm `/api/v1/ready` returns `model_key_configured: true`; run the bakery sample and confirm the saved-result notice on the second run.
6. Replace the sample cache only by a real live run: never paste a fake result into the database.

## Repository layout

```
backend/            FastAPI app, tests, requirements, pyproject.toml
frontend/           React + Vite app, unit tests, Playwright e2e/
eval/               evaluation cases (draft) and harness
context/            requirements, problem analysis, decisions (planning phase)
planning/           architecture, plan, tracker, acceptance criteria, Round 3 roadmap, HANDOFF.md
docs/reference/     organiser PDFs (not committed)
Dockerfile, render.yaml, .github/workflows/ci.yml
```

## Team

**Yash Ramesh Sawant**, Team HAT-TRICK (solo). Only the team leader submits the Round 2 form.
