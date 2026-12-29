# Handoff — BriefReady, Round 2

**Read this first if you are continuing this project in a new session.**

Written: 29 December 2026 (evening IST) by the OpenCode session that built the Round 2 application.
Repo: `C:\Users\Dell\Brief_Ready` · GitHub: `https://github.com/YSawant772005/Brief_Ready` (**public**) · Branches: `main` and `handoff/round2-continue`, both pushed and at the same commit (the tip of `handoff/round2-continue`; `main` was fast-forwarded to it). CI is green.
Owner: **Yash Ramesh Sawant**, Team **HAT-TRICK** (solo). Only Yash submits the Round 2 form.

---

## 1. Mission and deadline

Build, deploy and submit **BriefReady** for Round 2 of the **CodeOfDuty Hackathon**:
paste one vague client message -> evidence-backed **Confirmed / Unclear / Missing** review -> editable brief, checklist and ranked client questions. Then name three substantial Round 3 improvements.

- Round 2 window opened **29 December 2026, 10:00 AM IST**.
- The organiser PDF says "Thursday, 1st Jan, 10:00 AM", but **1 January 2027 is a Friday**. **Work to Thursday 31 December 2026, 10:00 AM IST** until Yash confirms with the organisers.
- **Free services only. No cards, no credits.** Stack: Groq (free plan), Neon (free PostgreSQL), Render (free Docker web service), GitHub (public repo + Actions).
- Submission form: `https://forms.gle/2hFyNPk3v1SWsS3w9`. Yash submits **once**. Team name, leader name and leader email must match Round 1.

### The one rule that must never break

**Never present an assumption or a graph idea as a confirmed client requirement.**

- **Confirmed** = firm client wording whose quote exists character-for-character, and a support check agreed; or something the user confirmed/added.
- **Unclear** = vague, tentative, conditional, open question, contradiction, tension/schedule risk, or a check that could not finish.
- **Missing** = a suggestion from the decision graph. It is never client scope and **never carries a quote**.
- The model only *proposes* claims; Python rules decide every status, gap, ranking and brief line.
- Answers and notes are always optional. An empty note is stored as `null`.

---

## 2. What is finished and verified

All numbers below were measured on 29 December 2026, locally on this machine and again in GitHub Actions CI (run `52470679288`, commit `259548a`: all three jobs passed). **Nothing is deployed yet.**

| Area | State | Measured locally | How to re-run |
|---|---|---|---|
| Backend app | Done | **83 tests passed**; `ruff check app tests` clean; `ruff format --check app tests` clean | `cd backend`, see section 10 |
| Frontend app | Done | `npm run lint` clean; `npm run typecheck` clean; **21 tests passed** in 5 files; `npm run build` succeeds | `cd frontend`, see section 10 |
| Browser tests | Done | **3 Playwright tests passed** (Chromium, offline limited mode) | `cd frontend; npx playwright test` |
| Evaluation harness | Code done, **never run live** | **7 unit tests passed**; `ruff check` / `format --check` clean on `eval/` | `backend\.venv\Scripts\python -m pytest eval\tests -q -p no:warnings` |
| Deployment files | Written, **never executed** | `Dockerfile`, `.dockerignore`, `render.yaml`, `.github/workflows/ci.yml` committed. Docker daemon not running locally. **CI is green on GitHub** (run `52470679288`, commit `259548a`): Backend checks, Frontend checks and Browser tests all passed | see sections 5 and 6 |
| Live model calls | **Blocked** | No `.env` / `GROQ_API_KEY` on this machine yet | see section 3 |
| Evaluation results | **None** | 4 draft dev cases exist, all `reviewed_by: null` | see section 5 |
| Deployment | **Not created** | No Neon or Render account yet | see section 6 |
| User testing | **None** | 0 people | see section 4 step 7 |

### What was built (all committed on `main`, now also on this branch)

- **Backend** (`backend/app/`): FastAPI app with `/api/v1` routes, workspace cookie, SQLite locally / PostgreSQL in production, Pydantic settings, structured logging that never logs request text or quotes, request-id + origin check + body limit + security headers + Content-Security-Policy middleware.
- **Engine**: Evidence Lock (code locates quotes character-for-character; a support model check classifies supported/partial/unsupported/unverified; invented quotes block the claim into "Blocked by evidence checks"), conflict check with three natures, YAML decision graph discovery, question ranking, review/edit/confirm/reopen/add-item/conflict-resolve actions, brief/checklist exports.
- **Interface** (`frontend/src/`): Home (one textarea, "Analyse request", 3 samples, privacy note, no project name/date), Review, Questions, Brief (with Checklist and "Waiting for the client"), Projects, Notes; copy/export; 360px layout; limited-mode and queued states.
- **Deployment/CI**: multi-stage `Dockerfile` (node build -> Python runtime, non-root user, serves built React from FastAPI), `render.yaml` (free Docker web service, health check `/api/v1/health`), GitHub Actions CI with three jobs (backend, frontend, Playwright browser).
- **Evaluation harness** (`eval/`): case validator, scoring, live runner, single-prompt baseline, 4 draft dev cases, 7 unit tests.
- **Docs**: `README.md` rewritten with architecture, model/library/service licences, AI disclosure, changes since Round 1, limits, privacy, Round 3 names, run/test/deploy instructions. `planning/IMPLEMENTATION_TRACKER.md` and the AI disclosure in `context/REQUIREMENTS_AND_CONSTRAINTS.md` updated truthfully.

### Commits (newest first; `main` and `handoff/round2-continue` share this line)

```
259548a T-05: list httpx in dev requirements (openai 3.x brings httpx2, CI could not collect tests)
85a88b7 Handoff: record Round 2 status, blockers and next steps on a new branch
e98661d T-23: fix eval lint and formatting, check eval formatting in CI
98332e2 Docs: update README, AI disclosure and tracker for the Round 2 build
a9ba5e3 T-23: add evaluation validator, scoring, live runner and draft dev cases
a53dcf6 T-01/T-05: add Docker image, Render blueprint, CI and Playwright browser tests
520615f T-17 to T-22: add React interface aligned with the brief and review rules
7d5d8d9 T-06: add engine and API tests (83 passing)
78762d7 T-05: add storage, golden-rule store, brief builder, API and limits
aa1641d T-04: build the evidence-checking pipeline with conflict natures and queueing
3bf70e9 T-03: add decision graph knowledge and Groq-only model client
fd5d8fa Tracker: correct the orchestrator model
```

The `259548a` commit fixes the only CI failure so far: `openai==3.76.1` depends on `httpx2`, not `httpx`, so the tests' `import httpx` failed during collection on a clean GitHub runner (it passed locally only because `httpx` happened to be installed). `httpx==0.29.0` is now in `backend/requirements-dev.txt`. **Keep test-only imports listed in `requirements-dev.txt`.**

After this handoff was first written, `main` was fast-forwarded from `98332e2` to the branch tip so CI (which triggers on pushes to `main`) could verify the complete line, including the eval lint fixes and the `httpx` fix. Both branches now point to the same commit. Earlier commits `e98661d`/`85a88b7` had been pushed before the ff; their hashes did not change.

CI history so far:

| Run | Commit | Result |
|---|---|---|
| [52470237923](https://github.com/YSawant772005/Brief_Ready/actions/runs/52470237923) | `98332e2` | **Failed**: Frontend passed; Backend pytest failed at collection (missing `httpx`); Browser skipped |
| [52470679288](https://github.com/YSawant772005/Brief_Ready/actions/runs/52470679288) | `259548a` | **Passed**: Backend checks, Frontend checks, Browser tests all succeeded (29 Dec 2026, 07:12–07:13 UTC) |

---

## 3. Blocked on Yash (do these first — nothing live can proceed without them)

1. **Create `C:\Users\Dell\Brief_Ready\.env`** from `.env.example` with `GROQ_API_KEY=<key from console.groq.com>`.
   - Never paste the key in chat, never commit `.env` (it is gitignored). Ask Yash to edit the file himself and only confirm "done".
   - In Groq console, turn on **Zero Data Retention** (Data Controls).
   - Verify without printing the key:
     ```powershell
     cd C:\Users\Dell\Brief_Ready\backend
     .\.venv\Scripts\python -c "from app.config import get_settings; k=get_settings().groq_api_key; print('key set:', bool(k and k.get_secret_value().strip()))"
     ```
2. **Create free Neon and Render accounts** (GitHub sign-in is easiest). If either asks for a card, **stop and tell Yash**.
3. ~~Push the repository to GitHub and confirm it is public~~ — **Done** (29 Dec 2026): `https://github.com/YSawant772005/Brief_Ready` is public (`visibility: public`, `private: false` via the unauthenticated GitHub API), `main` and `handoff/round2-continue` are pushed, and CI passed on `259548a`. Yash only needs to push later commits.
4. **Confirm the deadline wording with the organisers** (Friday 1 Jan vs Thursday 31 Dec). Until clarified, work to Thursday 31 December 2026, 10:00 AM IST.
5. **Confirm the three Round 3 names** (`Client Answer Link`, `Two Readings`, `Living Brief`) are final, because C5 requires the exact same wording in the Google Form, README and PDF.
6. **Review the AI-written evaluation cases** (`reviewed_by: null`) and set `reviewed_by` only for cases he has really checked.
7. **Fix the disclosure entries only Yash knows:** exact model name shown in his OpenCode session history, tools used for the Round 1 deck, and Round 1 team/leader details for the form.

Check whether `.env` exists right now:

```powershell
Test-Path C:\Users\Dell\Brief_Ready\.env
```

As of this handoff: `.env` does **not** exist. `gh` CLI is not installed on this machine. `origin` is `https://github.com/YSawant772005/Brief_Ready.git`; both `main` and `handoff/round2-continue` are pushed with `GIT_TERMINAL_PROMPT=0` / `GCM_INTERACTIVE=never` working non-interactively from this machine. If a future push asks for credentials, ask Yash to run `git push` himself and report the exact error.

---

## 4. Next steps, in order

### Step 1 — Live smoke tests (needs `.env`)

Run the pipeline on the 3 built-in samples (`backend/app/services/samples.json`) and the owner's examples. Call `runner.analyse(text, None, on_stage)` directly or start the app and use the UI. Watch `meta.metrics` (tokens, calls, duration) and `state`:

- expected: `state == "done"`, every Confirmed/Unclear item has spans that slice the original text exactly, Missing items have no spans;
- the bakery sample should be `done`; the one-line sample (`10+` chars is the minimum) and clinic sample too;
- owner's stress cases: e-commerce request with contradiction, schedule risk ("launch in 10 days" vs content "after 15 days"), tension ("simple but feature-rich"), and a near-miss that should not be flagged. See `planning/TESTING_STRATEGY.md` (T1–T20) and `planning/ROUND2_ACCEPTANCE_CRITERIA.md`;
- if prompts misbehave, tune `backend/app/llm/prompts/extract_v1.md`, `support_v1.md`, `conflict_v1.md` (bump `VERSIONS` in `prompts/__init__.py` when text changes — the cache key includes it).
- check that `rate_limited` / `unavailable` end in `done_limited` with the right notice, never a crash or a fake confirmation. Limited-mode strings used by browser tests: `"No language model is set up, so the request was not analysed."` and `"Nothing has been confirmed."` — do not change them without updating `frontend/e2e/app.spec.ts`.
- log in to Render/start local and test the whole flow in a browser: Home -> sample -> Review (answer optional, leave a blank note -> `null`, unresolved/cancel allowed) -> Questions -> Brief -> copy/export; verify all 12 brief sections in `SECTION_TITLES` order, always-shown sections showing "To be confirmed", "Not included", "Unresolved decisions" lines each prefixed `To be confirmed: `, and "Questions for the client".

**Quota maths:** free limits are per model: 10 requests/min, 100 requests/day, 8,000 tokens/min, 200,000 tokens/day. One full analysis uses up to **3 model calls** (extract + support check + conflict check; the support and conflict checks start together but the client's semaphore sends one HTTP request at a time, so wall time is roughly the sum of the calls). Extraction is on `qwen/qwen3.8-27b` with fallback `openai/gpt-oss-120b` on 429; support check is `openai/gpt-oss-120b` fallback `gpt-oss-20b`; conflict check is `openai/gpt-oss-20b` fallback `gpt-oss-120b`. Budget carefully: tens of analyses per day per model, not hundreds. The README figure "roughly 36 full analyses/day before fallback" is an estimate — replace it with a real figure from `meta.metrics` once measured.

**Sample cache:** the 3 built-in samples in `backend/app/services/samples.json` reuse a stored `done` result whose `cache_key` matches (6 model settings + `engine_fingerprint()`), only when the incoming text matches exactly and `received_on is null`. Limited/unavailable results are never cached. Warm the cache by running each sample once for real after prompts are final (re-run the live UI or call the API); never insert fake results into the database. Warmed samples skip `check_limits`.

### Step 2 — Finish the evaluation

Read `eval/README.md` first. Current state:

- `eval/cases/dev/dev01.yaml`–`dev04.yaml`: 4 draft cases (yoga studio 370 chars, pickle shop 332, housing society app 430, design-only loyalty screens 286). 6–9 claims each, 0 conflicts. All `reviewed_by: null`, `needs_review: True`. Header rewritten to "Written and labelled by an AI assistant (OpenCode session, Round 2). Needs human review by Yash." (the old header credited Claude Sonnet 5.6; do not credit a model that did not write them).
- Runner: `eval/run_eval.py`; validator: `eval/cases.py`; scoring: `eval/scoring.py`; baseline prompt: `eval/baseline_prompt.md`; tests: `eval/tests/test_eval.py`.
- The runner needs `GROQ_API_KEY`. Exit codes/messages: raises `SystemExit` if no key; refuses (does not write scores for) a limited/failed BriefReady run unless `--allow-limited` is passed.
- Cache: `eval/.cache/` (gitignored), key includes mode, scoring version, git commit, case id/text, model settings, prompt versions, graph version, baseline prompt hash. Results: `eval/results/<UTC stamp>-<label>-<logic>.json` (commit these). Commit code before a formal run or pass `--no-cache`. A dirty working tree prints a warning and is recorded in metadata.
- Baseline: one prompt to the same extractor model (`llm.complete("extract", baseline_prompt, ...)`), strict JSON schema `BaselineOutput` (claims with category/statement/status/quote). Quote spans are found by exact search; invented quotes get `invalid_quotes` and cannot match a claim. Baseline has no questions/conflicts/graph items, so those metrics are only computed for BriefReady.

What is still missing in `eval/`:

1. More **dev** cases (strategy target 10; 4 exist). Include at least one with a real contradiction, one possible contradiction/tension, one schedule risk, and one critical case.
2. **heldout** set (`eval/cases/heldout/`, target 20) — write before final tuning, then **freeze**: do not tune prompts on it.
3. **conflicts** set (`eval/cases/conflicts/`, target 12 real conflicts + 12 near misses). Mark near misses `near_miss: true`; `conflicts: []`. For real conflicts give the two exact quotes and `nature`.
4. **Planted false claims** set (target 20) — not built yet. Testing Evidence Lock without relying on extraction: feed cases whose expected answer is that a claim should be blocked/unsupported; can reuse the scoring shape or add a small script. Not currently supported by `run_eval.py`.
5. Optional runner upgrades: `--repeat N` for 3-run consistency (D1 also asks for 30-run stability; script a loop and respect 100 req/day/model), and structure-valid-at-first-attempt tracking (client currently retries internally, so this is not measured).
6. Run `eval/cases.py` validation before committing each case (quotes must appear exactly in `text`, `id` must match file name, categories/statuses/natures in allowed sets).
7. `eval/tests/test_eval.py` has 7 passing tests covering validation, matching, evidence validity, baseline invalid quotes, top-5 questions, conflicts/near-miss, aggregation. Extend if you change scoring.

Run commands (from repo root):

```powershell
$env:PYTHONIOENCODING='utf-8'
backend\.venv\Scripts\python eval\run_eval.py --set dev --logic both
backend\.venv\Scripts\python eval\run_eval.py --set conflicts --logic briefready
backend\.venv\Scripts\python eval\run_eval.py --set heldout --logic both
```

Rules for reporting: always give counts (`3 of 40 (7.5%)`), never drop weak results, mark unreviewed labels honestly, never invent accuracy numbers or testers. Targets (from `planning/TESTING_STRATEGY.md`, set before data existed): False-Confirmed Rate <= 2% (0 in critical cases), evidence validity 100%, claim recall/precision >= 85%, status accuracy >= 85%, vague recall >= 85% / precision >= 80%, missing recall >= 85% / precision >= 80%, conflict recall >= 80%, near-miss false alarms <= 20%, must-ask in top five >= 70%, structure valid at first attempt >= 95%, consistency >= 90%, p95 time <= 30 s (excluding queue wait; queued runs are excluded from the 150 s run timeout and show "Waiting for a free slot").

For D2 (blocked-model limited mode) record one deliberate run with `--allow-limited` when the key is missing or a model is unavailable, and keep that result file as evidence.

### Step 3 — Re-verify everything after tuning

```powershell
# backend
cd C:\Users\Dell\Brief_Ready\backend
$env:PYTHONIOENCODING='utf-8'
.\.venv\Scripts\python -m pytest tests -q -p no:warnings
.\.venv\Scripts\python -m ruff check app tests
.\.venv\Scripts\python -m ruff format --check app tests
.\.venv\Scripts\python -m ruff check ../eval
.\.venv\Scripts\python -m ruff format --check ../eval
.\.venv\Scripts\python -m pytest ../eval/tests -q -p no:warnings

# frontend
cd C:\Users\Dell\Brief_Ready\frontend
npm run lint
npm run typecheck
npm run test
npm run build
npx playwright test    # needs frontend\dist built and backend\.venv present; starts local backend on port 8123 with GROQ_API_KEY='' (limited mode)
```

Optional backend tests worth adding if time: project expiry/cleanup (D9), reopening a resolved conflict, sample cache reuse with matching/mismatching key, queue heartbeats.

### Step 4 — Deploy (see section 6) and test the live URL in a private window

- `/api/v1/ready` returns `model_key_configured: true` (and database/graph ok).
- Cold start shows "Waking the server. This can take up to a minute." (free Render spins down).
- Bakery sample -> full review -> brief -> copy/export -> second run shows the saved-result notice (`sample_result_reused`).
- 360px width and keyboard navigation.
- Check the workspace cookie works over HTTPS (`Secure`, `HttpOnly`, `SameSite=Lax`), and that cross-origin POST is refused.

### Step 5 — Update docs and tracker with real numbers

- `README.md`: replace "no live runs yet" statements with real measured results, real sample-cache state, CI status, live URL.
- `planning/IMPLEMENTATION_TRACKER.md`: update phase states and measured results.
- `planning/ROUND2_ACCEPTANCE_CRITERIA.md`: tick only verified items (D4 only after CI is green on GitHub; deployment items after live checks).
- `planning/HANDOFF.md`: update or mark superseded.

### Step 6 — Submit (Yash only, once)

Have Yash complete `https://forms.gle/2hFyNPk3v1SWsS3w9` with: working live link (no sign-in), public repo URL, updated PDF on Google Drive shared "Anyone with the link" Viewer, live features only, tech details, changes from the original plan and why, what does not work yet, and the three Round 3 improvements using the **exact** names below. Team HAT-TRICK / Yash Ramesh Sawant / leader email must match Round 1.

### Step 7 — User testing (if any time remains; never fake it)

0 people have tested. If real people try it, record honestly what they did. Do not invent feedback.

---

## 5. Deployment runbook (free stack, no cards)

1. **GitHub — already done.** The repository is public at `https://github.com/YSawant772005/Brief_Ready.git` and CI is green at `259548a` (see section 2). Remote is `origin`, branches `main` and `handoff/round2-continue`. Any push to `main` triggers `.github/workflows/ci.yml` (backend, frontend, browser jobs). If a push fails with an auth/network error, report the exact error to Yash and ask him to run `git push` from his own terminal. Browser job installs `backend/requirements.txt`, runs `npx playwright install --with-deps chromium`, downloads the built `frontend/dist` artifact, and runs `npx playwright test`; it auto-detects `../backend/.venv/Scripts/python.exe` locally, else `PYTHON` env var, else `python`.
2. **Neon:** create a free project, copy the PostgreSQL connection string. App rewrites it to `postgresql+psycopg://`; tables are created at startup by `metadata.create_all` (no Alembic migrations yet).
3. **Groq:** create the API key (put it in local `.env` first for step 1), enable Zero Data Retention.
4. **Render:** New -> Blueprint, pick the repo. `render.yaml` defines a free Docker web service with `healthCheckPath: /api/v1/health`, requires `GROQ_API_KEY` and `DATABASE_URL` (`sync: false`), and generates `COOKIE_SECRET`. **Do not add a second worker or change the start command** — the queue, limits, per-loop semaphores and run bookkeeping live in process memory. One Uvicorn worker serves both the API and the built React app on `$PORT`.
5. **Dockerfile notes:** multi-stage (node:24-slim build -> python:3.11-slim runtime, non-root user 10001). It has **never been built locally** (Docker Desktop was not running). Build it in Render; if the build fails, read the Render logs. Do not claim Docker was tested locally unless someone actually runs `docker build`.
6. **After deploy:** test in a private window as in section 4 step 4. Then warm the 3 sample results with real live runs and confirm the second run reuses the stored result with the notice.
7. Keep `.env`, `docs/reference/*.pdf`, `*.db`, `eval/.cache/` out of git (already ignored). Use explicit path specs when committing.

---

## 6. Submission checklist and C5 wording

Form: `https://forms.gle/2hFyNPk3v1SWsS3w9` — only Yash submits, once.

- [ ] Live URL works without sign-in (private window).
- [x] GitHub repo is public and `main` contains the current code, README and docs (verified 29 Dec 2026; re-check after final commits).
- [x] CI is green on GitHub at commit `259548a` — [run 52470679288](https://github.com/YSawant772005/Brief_Ready/actions/runs/52470679288), all three jobs passed (re-check after final commits).
- [ ] Updated PDF uploaded to Google Drive, shared "Anyone with the link" -> Viewer, link opens in a private window.
- [ ] PDF describes only live features; included in PDF: live link, repo link, tech details, libraries/tools with licences, AI disclosure, changes from original plan and why, what does not work yet, real measured results, Round 3 names.
- [ ] Team HAT-TRICK, leader Yash Ramesh Sawant, leader email match Round 1.
- [ ] Round 3 improvement names are **word for word identical** in the form, README and PDF.

### The three Round 3 improvements (use these exact names and descriptions)

1. **Client Answer Link** — The client opens a private link, answers the questions and approves the brief. Answers pass through the same evidence checks.
2. **Two Readings** — The client sees two different projects that both match their own words, and taps the one they meant.
3. **Living Brief** — Later messages are added to the project, showing what is new, changed or now in conflict.

Source: `planning/ROUND3_ROADMAP.md`. "Cost of Silence", acceptance criteria and specialist packs are **not** promised. Round 3 features (client portal, WhatsApp/email, Jira, estimation engine, collaboration) must not be built in Round 2.

---

## 7. Product rules the next model must not break

- **Minimum input:** client message only, 10–6,000 characters. Home shows one textarea, short instruction, **Analyse request** button, 3 samples, privacy note. No project name, no "Date received" field, no questions before first analysis.
- **Statuses:** Confirmed / Unclear / Missing stay distinct. Confirmed and Unclear items from the client show exact highlighted quotes in the original text; Missing items never show quotes and are labelled as suggestions. Model output has no status field; Python decides.
- **Conflicts:** `contradiction` (hard; merges into one `conflict:<id>` Unclear item with both phrases), `possible_contradiction` (tension; `reason_code="tension"`, `importance=3`, question bonus 2, underlying claims stay separate), `schedule_risk` (separate Unclear item, `importance=5`, question bonus 4, does not flip underlying claims). Each conflict explains what is wrong, shows both original phrases, why clarification is needed, and what question to ask.
- **Relative durations** ("in 10 days") are `vague_term` Unclear for deadline because `received_on` is `null` from the UI.
- **Category `quality`** = "Non-functional requirements" (speed, security, accessibility, reliability).
- **Brief sections** (screen and exports must both follow `backend/app/services/brief.py`):
  - Project overview: one sentence from confirmed deliverables, or "To be confirmed".
  - Category sections in `SECTION_TITLES` order, non-exclusions only: Objectives (`goal`), Deliverables (`deliverable`), Functional scope (`feature`), Non-functional requirements (`quality`), Design (`design`), Content (`content`), Timeline (`timeline`), Budget (`budget`), Constraints (`constraint`), Responsibilities and dependencies (`responsibility`), Audience (`audience`), Acceptance criteria (`acceptance`).
  - `ALWAYS_SHOWN` (`goal`, `deliverable`, `feature`, `timeline`, `budget`, `acceptance`) always appear with "To be confirmed" when empty; others only when non-empty.
  - **Not included** (exclusions, if any).
  - **Unresolved decisions**: all non-dismissed Unclear + Missing with `importance >= 3`, every line prefixed `To be confirmed: `, never mixed into category sections.
  - **Questions for the client** (included questions).
  - Confirmed labels: "Confirmed by you" / "Added by you" (plus "Your wording" if edited). Notes are optional; empty note -> `null`. Project type and date interpretations never appear as client facts.
- **Checklist:** tickable "To do" lines for confirmed non-exclusion items in `deliverable, feature, quality, design`; "Not included"; **"Waiting for the client"** lines each prefixed `To be confirmed: `.
- **Edits preserve status** (editing a `user_text` quote does not promote Unclear to Confirmed). Exports: Markdown/text ready to email — copy brief, checklist, questions, all; download Markdown.
- **API contract:** `backend/app/schemas/api.py` is authoritative; `frontend/src/api/types.ts` mirrors it; change endpoints return full `ProjectDetail`. Routes under `/api/v1`: `POST /projects` (202 `{project_id, run}`), `GET /projects/{id}`, `POST /items/{id}/confirm` (`version, answer, note?`), `POST /items/{id}/reopen` (`version`), `PATCH /items/{id}`, `POST /projects/{id}/items` (201), `POST /conflicts/{id}/resolve` (`choice: kept_a|kept_b|other, answer?, note?`), `PATCH /questions/{id}`, `GET /projects/{id}/export?part=brief|checklist|questions|all&format=text|markdown`, `DELETE /workspace` (204), `GET /samples`, `GET /ready`, `GET /health`. Errors: `{error:{code,message,field,request_id}}` (`VERSION_CONFLICT` 409, `DAILY_LIMIT`/`RATE_LIMIT` 429 with `Retry-After`, `REQUEST_TOO_SHORT`/`REQUEST_TOO_LONG` 422).
- **Limits:** `MIN_REQUEST_CHARS=10`, max 6,000 chars, `runs_per_hour=10` per workspace, `20` per hashed IP address, `daily_run_limit=60` per workspace, `run_timeout_seconds=150` (queue wait excluded), `retention_days=30`, `STALE_AFTER=240 s` in `views.py` so queued runs aren't prematurely marked stale. `RunState`: `queued|extracting|verifying|discovering|done|done_limited|failed`; queued runs heartbeat every 15 s with the "Waiting for a free slot" label.
- **Privacy copy:** "Your text is sent to Groq, which runs the open models that analyse it, and is deleted from BriefReady after 30 days. Remove passwords and personal details first."
- **No invented results.** Never invent accuracy percentages, test results, user feedback or tester counts. Label AI-written eval cases as needing Yash's review (`reviewed_by: null`). Disclose AI tools truthfully.

---

## 8. Repository map

```
C:\Users\Dell\Brief_Ready\
  README.md                     full project README (rewritten 29 Dec)
  Dockerfile, .dockerignore, render.yaml, .env.example
  .github/workflows/ci.yml      backend + frontend + browser jobs
  backend/
    app/
      main.py, config.py        Settings reads repo-root .env (ROOT / ".env")
      api/                      routes, deps/cookie, middleware, errors
      services/                 workspaces, runs, review actions, brief.py, samples.json, cleanup
      pipeline/                 runner.py (analyse, rediscover), extract, support, conflicts, discover, rank, status, lexicon
      llm/                      client.py (Groq client, fallback, queue semaphores), prompts/*.md + VERSIONS
      knowledge/                graph.yaml + loader.py (49 decisions), vague terms
      models/                   SQLAlchemy tables
      schemas/                  api.py (authoritative contract), pipeline.py, enums.py
    tests/                      83 tests; tests/api/conftest.py has ApiLLM fake + client_app harness
    requirements.txt, requirements-dev.txt, pyproject.toml (ruff 0.17.8, line-length 100)
  frontend/
    src/api/types.ts            mirrors backend schemas
    src/lib/labels.ts           CATEGORIES, ALWAYS_SHOWN, CHECKLIST_CATEGORIES, PROJECT_TYPES
    src/features/brief/         BriefPage.tsx + briefModel.ts mirror brief.py
    src/features/review/        rows.tsx, dialogs.tsx (optional notes, nature-aware titles)
    src/features/home/          HomePage.tsx (minimum input), samples.ts
    src/api/mock/               MSW mock handlers for tests
    e2e/app.spec.ts, playwright.config.ts   Playwright tests (port 8123, SQLite briefready-e2e.db, empty GROQ_API_KEY)
  eval/
    cases.py, scoring.py, run_eval.py, baseline_prompt.md, README.md
    cases/dev/dev01..dev04.yaml  (all reviewed_by: null)
    tests/test_eval.py           7 tests
  context/                      planning-phase requirements, analysis, decisions (AI disclosure table updated)
  planning/                     architecture, plan, tracker, acceptance criteria, testing strategy, Round 3 roadmap, this handoff
  docs/reference/               organiser PDFs (gitignored)
```

---

## 9. Commands cheat sheet (Windows PowerShell)

Shell notes: the shell is **PowerShell**. No bash heredocs. Pass Python scripts as `@' ... '@ | & .venv\Scripts\python -` (or `python`). Use `\uXXXX` escapes if needed. `Get-Content` may garble `₹`/em-dashes in the console; files are valid UTF-8. Set `$env:PYTHONIOENCODING='utf-8'`.

```powershell
# Backend tests + lint (from C:\Users\Dell\Brief_Ready\backend)
$env:PYTHONIOENCODING='utf-8'
.\.venv\Scripts\python -m pytest tests -q -p no:warnings
.\.venv\Scripts\python -m ruff check app tests
.\.venv\Scripts\python -m ruff format --check app tests

# Eval lint + tests (from backend, where pyproject/ruff config applies)
.\.venv\Scripts\python -m ruff check ../eval
.\.venv\Scripts\python -m ruff format --check ../eval
.\.venv\Scripts\python -m pytest ../eval/tests -q -p no:warnings

# Frontend checks (from C:\Users\Dell\Brief_Ready\frontend)
npm run lint
npm run typecheck
npm run test
npm run build
npx playwright install chromium   # once per machine
npx playwright test               # expects frontend\dist built and backend\.venv python

# Local dev servers
# terminal 1 (backend, port 8000):
cd C:\Users\Dell\Brief_Ready\backend; .\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
# terminal 2 (frontend, port 5173, proxies /api to 8000):
cd C:\Users\Dell\Brief_Ready\frontend; npm run dev
# OR single port: npm run build, then uvicorn app.main:app --port 8000 and open http://127.0.0.1:8000

# Git (use explicit pathspecs; never commit .env, *.db, eval/.cache, docs/reference/*.pdf)
cd C:\Users\Dell\Brief_Ready
git status --short --untracked-files=all
git add README.md planning/HANDOFF.md; git commit -m "..."
git push -u origin main
git push -u origin handoff/round2-continue
```

Python environment: `backend\.venv` uses system Python 3.11.5 (`C:\Users\Dell\Brief_Ready\backend\.venv\Scripts\python.exe`). Node 24 is required by the frontend; `npm ci` for a clean install. Local SQLite files (`*.db`) are gitignored.

Useful endpoints when running: `GET /api/v1/health`, `GET /api/v1/ready` (db + graph + whether a model key is configured), `GET /api/v1/openapi.json` (docs at `/api/docs` in development), `GET /api/v1/samples`.

---

## 10. AI disclosure — the honest version

Keep this consistent in `README.md`, `context/REQUIREMENTS_AND_CONSTRAINTS.md`, the tracker, the PDF and the form.

| Tool | Actually used for | Status |
|---|---|---|
| Claude Opus 5.6 (in OpenCode) | Earlier research, architecture and documents in `context/` and `planning/`, starter decision graph and visual mockup | Used in planning phase |
| OpenCode coding agent, session model `DeepSeek V4.1 Flash 1214 Free` (provider `opencode`) | All Round 2 application code, tests, deployment/CI files, evaluation harness, README and this handoff | Used |
| Claude Sonnet 5.6 orchestrator + four agents | Planned for application code | **Not used** — Anthropic subagents failed with `Your credit balance is too low to access the Anthropic API`; the orchestrator built directly |
| Qwen3.8-27B, GPT-OSS 120B, GPT-OSS 20B on Groq | Analysing requests inside the running product | Configured; **live runs pending a key** |
| AI assistant (this OpenCode session) | Draft evaluation cases in `eval/cases/` | **Not human-reviewed** (`reviewed_by: null`) — Yash must review |
| Tools used for the Round 1 deck | Unknown to the planner | **Yash to complete** |

Notes:
- The session model label is what this environment reports (`DeepSeek V4.1 Flash 1214 Free` via provider `opencode`); earlier planning notes called the planner `Claude Opus 5.6` and checkpoint notes once said `big-pickle`. **Yash should verify the exact model names shown in his OpenCode session history** and treat history as the source of truth if they differ.
- The existing `eval/cases/dev/*.yaml` header originally credited "Claude Sonnet 5.6"; it was changed to "an AI assistant (OpenCode session, Round 2)" because Sonnet 5.6 did not write them. Do not add credit to a model that did not do the work.

---

## 11. Gotchas and open questions

- **No `.env` yet.** Nothing live has been tested: no real Groq call, no real token counts, no real latency, no evaluation numbers. Every "passed" figure above is offline/local.
- **Free-tier reality to disclose:** one analysis at a time globally; busy visitors queue (heartbeats every 15 s; label "Waiting for a free slot"); 6,000-char cap; per-model 100 req/day and 200k tokens/day; Render free sleeps after inactivity (first request up to a minute); one Uvicorn worker only.
- **Sample cache needs warming by real runs** after prompts are final; do not seed the database by hand.
- **Changing prompt text requires bumping `VERSIONS`** in `backend/app/llm/prompts/__init__.py`; the sample `cache_key` and eval cache key include it.
- **Model IDs on Groq may change.** Verify `qwen/qwen3.8-27b`, `openai/gpt-oss-120b`, `openai/gpt-oss-20b` exist on the Groq free plan and check their model cards for licences before the final PDF. If a model ID changed, update `.env.example`, README and `backend/app/config.py` defaults together.
- **GitHub repo is public and pushed** (`visibility: public`), with CI green at `259548a` (run `52470679288`). If a future push fails, report the exact error rather than guessing. The repo was verified public through the unauthenticated GitHub API and the Actions page opens signed out.
- **CI lesson:** `openai==3.76.1` depends on `httpx2`, not `httpx`. Tests import `httpx` directly (ASGI transport + fake 429 responses), so `httpx==0.29.0` must stay in `backend/requirements-dev.txt`; without it pytest fails at collection with exit code 2 on a clean runner. When adding a test dependency, add it to `requirements-dev.txt`, not just your local venv.
- **CI triggers on pushes to `main` and on pull requests only**; pushing `handoff/round2-continue` alone does not run it. Both branches currently point to the same commit; keep them in sync (or merge) when committing more work, since the job runs on `main`.
- **Docker image never built locally.** Render's build is the first real test.
- **Deadline wording discrepancy** — confirm with organisers; default to Thursday 31 December 2026, 10:00 AM IST.
- **Round 3 names** — `Client Answer Link`, `Two Readings`, `Living Brief` are the recommended wording from `planning/ROUND3_ROADMAP.md`; Yash has not explicitly confirmed them as final. C5 (15 pts) checks identical wording in Form, README and PDF.
- **Open question for Yash:** whether to open a pull request for `handoff/round2-continue` or merge it into `main`. The code on `main` is identical except the eval lint/format fixes and CI format line (`e98661d`) and this handoff; merging or fast-forwarding `main` to the branch keeps everything in one line of history.
- **Do not** build Round 3 features, add login/team accounts, add Neo4j, add OpenRouter, or claim testers/results that do not exist.
- **Do not** change the limited-mode notice strings without updating the Playwright e2e test.
- **Do not** edit labels after seeing results unless relabelled as development data and said so.

---

## 12. One-line summary for a brand-new session

BriefReady's Round 2 app, tests, deployment files and eval harness are built and green locally and in CI (backend 83, frontend 21, browser 3, eval 7; all three GitHub jobs passed at `259548a`), pushed to the public repo `https://github.com/YSawant772005/Brief_Ready` on `main` and `handoff/round2-continue`. Nothing is deployed and no live model call has run. Yash must create `.env` with `GROQ_API_KEY` and create Neon/Render accounts (no cards), and confirm the deadline and Round 3 names. Then: run live smoke tests and tune prompts, write remaining eval cases (dev 4/10, heldout 0/20, conflicts 0/24, planted false claims 0/20), run and commit real eval results, deploy to Render, verify on the live URL, update README/tracker/acceptance criteria with real numbers, and have Yash submit the Google Form once with identical Round 3 names in Form, README and PDF.
