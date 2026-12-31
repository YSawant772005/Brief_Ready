# Implementation Tracker

The real state of the build. **"Done" means built, tested and committed.** Update it whenever a phase changes.

Last updated: 29 December 2026 (Round 2 session 2; live Groq smoke tests, prompt v2 tuning, and dev + conflicts evaluations recorded locally)

## Who built it

The plan assumed one Claude Sonnet 5.6 orchestrator and four Claude Sonnet 5.6 agents. In practice the Anthropic subagents were unavailable (`Your credit balance is too low to access the Anthropic API`), so **one OpenCode coding agent wrote the Round 2 code directly from the owner's plans**.

| Tool | Actually used for | Status |
|---|---|---|
| Claude Opus 5.6, in OpenCode | Earlier `context/` and `planning/` documents, starter decision graph and HTML visual reference (as recorded in [Requirements](../context/REQUIREMENTS_AND_CONSTRAINTS.md#ai-disclosure-record)) | Used in planning phase |
| OpenCode coding agent, session model `DeepSeek V4.1 Flash 1214 Free` (provider `opencode`) | All Round 2 application code, tests, Docker/CI files, README and handoff notes. **Yash should confirm the exact model name shown in session history.** | Used |
| Claude Sonnet 5.6 agents | Planned for engine, API, interface and evaluation | **Not used** (API credit balance too low) |
| Qwen3.8-27B, GPT-OSS 120B, GPT-OSS 20B on Groq | Runtime analysis inside the product | Verified live locally (smoke tests + 34 eval runs) |
| Antigravity AI coding assistant | Live smoke testing, `extract_v2`/`conflict_v2` prompt tuning, `_schedule_code_pairs` and `vague_terms.yaml` fixes, expanding dev/conflicts eval sets, and running live evaluations | Used |

## Suites and local checks (real, measured)

| Check | Result | Command |
|---|---|---|
| Backend tests | **83 passed** | `.venv\Scripts\python -m pytest tests -q -p no:warnings` |
| Backend lint/format | clean | `ruff check app tests`, `ruff format --check app tests` |
| Frontend lint/typecheck | clean | `npm run lint`, `npm run typecheck` |
| Frontend unit/component tests | **21 passed** | `npm run test` |
| Frontend production build | passes | `npm run build` |
| Playwright browser tests (Chromium, offline limited mode) | **3 passed** | `npx playwright test` |
| Evaluation harness tests + lint/format | **8 passed**, ruff clean | `python -m pytest ../eval/tests -q -p no:warnings`, `ruff check ../eval`, `ruff format --check ../eval` |
| GitHub Actions CI (backend, frontend, browser jobs) | **passed** at `259548a`, [run 52470679288](https://github.com/YSawant772005/Brief_Ready/actions/runs/52470679288), 29 Dec 2026 | repo is public: https://github.com/YSawant772005/Brief_Ready |
| Live Groq evaluation (`dev`, 10 cases, `reviewed_by: null`) | **10/10 done**; status acc **50/53 (94.3%)** vs baseline **40/53 (75.5%)**; FCR **13/49 (26.5%)** vs baseline **33/67 (49.3%)**; evidence **100%**; top-5 **30/42 (71.4%)**; p95 **5.73 s** | `eval/results/20261229T154314Z-dev-both.json` |
| Live Groq evaluation (`conflicts`, 12 real + 12 near-miss, `reviewed_by: null`) | **24/24 done**; conflict recall **10/12 (83.3%)**; near-miss false alarms **0/12 (0.0%)**; evidence **100%**; top-5 **21/24 (87.5%)**; p95 **3.16 s** | `eval/results/20261229T155043Z-conflicts-briefready.json` |

## Phases

| Phase | Tasks | State |
|---|---|---|
| 0. Permission and access | T-00 | Local `.env` with `GROQ_API_KEY` verified. **Still blocked on owner:** Neon account and Render account for deployment. |
| 1. Foundations | T-01 to T-05 | **Done locally.** Contracts, settings, DB layer, FastAPI app, SPA serving, Dockerfile, Render blueprint, CI workflow committed. Not deployed. |
| 2. Engine | T-06 to T-16 | **Done & live-verified.** Evidence Lock, conflict natures + schedule risk, decision graph, ranking, golden-rule store, review API, exports; live smoke tests run and prompts tuned to `extract_v2`/`conflict_v2`. |
| 3. Interface | T-17 to T-22 | **Done locally.** Home (minimum input), Review, Questions, Brief, Checklist, Notes, Projects; 21 tests + 3 browser tests. |
| 4. Prove and submit | T-23 to T-27 | **In progress.** Live evaluations recorded on 10 dev cases (vs baseline) and 24 conflict/near-miss cases (`34/34 done`, `0 failed`); all cases still `reviewed_by: null` pending Yash's review. Held-out (20) and planted-false-claim (20) sets not built yet. No user testing (0 people). Not deployed or submitted yet. |

## Capabilities asked for in the owner's Round 2 brief

| Owner's name | In the documents and code | State |
|---|---|---|
| Evidence Intelligence and Traceability Engine | Evidence Lock (quote location + support check) | Built and tested |
| Contradiction and Ambiguity Intelligence | Conflict Check, possible contradictions, schedule risks, vague-term detection | Built and tested |
| Context-Aware Gap Discovery Engine | Decision graph and Explained Question Ranking | Built and tested |
| Clarification questions, optional answers | Questions screen, optional notes (`null` when blank), optional confirmation | Built and tested |
| Editable brief and checklist | Brief screen, checklist, exports in text/Markdown | Built and tested |
| Home with minimum input | One textarea, "Analyse request", samples, privacy note, no project name/date | Built and tested |

## Changes made since the plan was approved

| Change | Reason |
|---|---|
| Free services only: Groq, Neon, Render | Owner's decision, 29 Dec |
| Groq only (OpenRouter dropped), three open models, one primary + fallback per step | Free limits apply per model, and a different maker checks the extractor |
| Decision graph in YAML, no Neo4j server | 49 decisions; no free graph server risk; deterministic and testable |
| The client's message is the only input. "Date received" removed from the screen. | Owner's minimum-input principle |
| Contradiction, possible contradiction and schedule risk are separate | Owner's brief: not every tension is a contradiction |
| Non-functional requirements are their own category (`quality`) | Owner's brief |
| Brief gathers open points in one "Unresolved decisions" section | Owner's suggested structure |
| Notes are optional when answering, stored as `null` when blank | Less typing; never force invention |
| One-at-a-time queue, queued heartbeats, 240s stale window, 150s run timeout | Free-tier limits and honest status while waiting |
| Saved sample results (3 built-in samples) | Show a real result without spending daily quota |
| 6,000-character cap, hourly/daily limits, 30-day cleanup | Free-tier and privacy limits |
| Playwright browser tests added; CI runs backend, frontend and browser jobs | D4 |
| Anthropic subagents replaced by one OpenCode coding agent | Anthropic API credit balance too low |
| Evaluation harness added: validator, scoring, live runner, single-prompt baseline, CI lint + 7 tests | Prove the signature features with real measured numbers (C1–C3, D6) |
| `httpx==0.29.0` added to `requirements-dev.txt` | `openai==3.76.1` depends on `httpx2`, not `httpx`; without it GitHub CI could not collect the API tests (first run failed, second passed) |
| Prompts bumped to `extract_v2` / `conflict_v2`; `_schedule_code_pairs` and `vague_terms.yaml` updated; `--delay` added to `eval/run_eval.py` | Live Groq smoke tests caught over-short quotes, merged contradicting claims, timeline-categorized content arrival dates, and missing subjective terms (`calm`, `minimal`, `fun`, `easy to handle`) |

## Blocked on owner before submission

1. Create `C:\Users\Dell\Brief_Ready\.env` with `GROQ_API_KEY=...` (never paste it in chat) and enable Zero Data Retention in Groq Data Controls.
2. Create free Neon and Render accounts (no card). If either asks for a card, stop and tell the user.
3. Confirm the deadline wording with organisers (the PDF/announcement inconsistency: Friday 1 Jan vs Thursday 31 Dec; work to **Thursday 31 December 2026, 10:00 AM IST** until clarified).
4. Confirm the three Round 3 names (`Client Answer Link`, `Two Readings`, `Living Brief`) are final for the form, README and PDF.
5. Review AI-written evaluation cases (`reviewed_by: null`) and update the AI disclosure with the exact session model and Round 1 deck tools.

Repository is already pushed to GitHub and **public**: https://github.com/YSawant772005/Brief_Ready (`main` and `handoff/round2-continue`). Nothing else is needed there except pushing later commits.

## Known limits

- Evaluation cases (10 dev, 24 conflicts/near-misses) are written and labelled by AI assistants (`reviewed_by: null`) and need Yash's review.
- Held-out (20) and planted-false-claim (20) evaluation sets are not written yet.
- No user testing has taken place (0 people).
- Docker image has not been built here because Docker Desktop was not running.
- Render/Neon deployment not done; live link not tested.
- GitHub Actions CI passed at `259548a` ([run 52470679288](https://github.com/YSawant772005/Brief_Ready/actions/runs/52470679288)); new local prompt/eval changes are not pushed yet.
