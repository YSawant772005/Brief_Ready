# Implementation Plan

For the coding agent and Yash. Work through tasks in order unless the dependency list allows otherwise.

> The build window is open until **1 January 2027, 10:00 IST**.

## Rules for the coding agent

1. Read the files listed in the root [README](../README.md) before writing code.
2. Do one task at a time. Finish its definition of done, then commit with the task number, such as `T-10: add quote location`.
3. Contracts come first. If a task needs a contract to change, change the contract, its tests and the document together, and record why.
4. Never weaken the golden rule to make a test pass.
5. Never write test results, feedback or metrics that were not produced by a real run.
6. If a document is wrong or silent, add the issue to [open questions](../context/ASSUMPTIONS_AND_OPEN_QUESTIONS.md) and choose the option closest to the golden rule.
7. Explain each finished task to Yash in plain language. He must be able to defend it to judges.

## Size

Sizes compare tasks with each other. They are not time estimates: **S** is one focused change, **M** is several connected changes, and **L** is a task to split across several commits.

The slowest parts are likely to be the human ones: labelling cases, reviewing the graph, finding testers and learning the code. **Start those early.**

## Order and dependencies

```mermaid
flowchart LR
    T00[T-00 Gate] --> T01[T-01 Repo]
    T01 --> T02[T-02 Contracts]
    T02 --> T03[T-03 Database]
    T03 --> T04[T-04 Skeleton]
    T04 --> T05[T-05 First deploy]
    T02 --> T06[T-06 Text tools]
    T02 --> T07[T-07 Model client]
    T07 --> T08[T-08 Choose model]
    T06 --> T10[T-10 Evidence Lock]
    T08 --> T10
    T02 --> T11[T-11 Decision graph]
    T10 --> T12[T-12 Conflict Check]
    T10 --> T13[T-13 Question ranking]
    T11 --> T13
    T12 --> T13
    T13 --> T14[T-14 Full pipeline]
    T04 --> T14
    T14 --> T15[T-15 Editing API]
    T15 --> T16[T-16 Export]
    T04 --> T17[T-17 Design base]
    T17 --> T18[T-18 Home]
    T17 --> T19[T-19 Review]
    T15 --> T19
    T16 --> T20[T-20 Questions]
    T16 --> T21[T-21 Brief]
    T19 --> T20
    T19 --> T21
    T20 --> T22[T-22 Finish UI]
    T21 --> T22
    T08 --> T09[T-09 Cases and baseline]
    T09 --> T23[T-23 Evaluate]
    T14 --> T23
    T22 --> T25[T-25 Harden]
    T23 --> T25
    T25 --> T26[T-26 User tests]
    T26 --> T27[T-27 Submission]
```

**Critical path:** T-00, T-01, T-02, T-07, T-08, T-10, T-12, T-13, T-14, T-15, T-19, T-21, T-22, T-25, T-26, T-27.

**Likely bottlenecks**

| Where | Why | Response |
|---|---|---|
| T-08 | Depends on outside services and a payment method | Create accounts during T-00 |
| T-10 | Hardest engineering, and the heart of the product | Finish the rules with saved responses before tuning prompts |
| T-11 | Needs Yash's own judgement | Review the graph now, since it is planning |
| T-19 | Hardest screen | Build against sample data early |
| T-26 | Depends on other people | Ask testers now |

---

## Phase 0: Gate

### T-00: Confirm permission and access (S, Yash)

- **Build:** nothing.
- **Why:** rules 1 and 4.
- **Do:** get the build window in writing, and ask Q2 and Q3. Create free Groq, Neon and Render accounts. Turn on zero data retention in Groq. Ask five testers. Review the decision graph.
- **Files:** `context/ASSUMPTIONS_AND_OPEN_QUESTIONS.md`
- **Test:** a test request to each model host succeeds.
- **Done when:** the window is confirmed open and recorded with its source.

## Phase 1: Foundations

### T-01: Repository setup (M)

- **Build:** the folder structure, tools, CI and local database.
- **Why:** every later task needs a clean, checked base.
- **Files:** `backend/`, `frontend/`, `docker-compose.yml`, `.env.example`, `.gitignore`, `.github/workflows/ci.yml`
- **Depends on:** T-00
- **Approach:** FastAPI and Vite starters, with Ruff, mypy, pytest, ESLint, Prettier and Vitest. Pin versions and commit lock files. Use Python 3.11 or newer. Record the scaffolding for disclosure.
- **Test:** CI passes on a trivial test in both parts. A secret scan runs.
- **Done when:** a fresh clone runs by following the README.

### T-02: Contracts (M)

- **Build:** all enumerations, Pydantic models and API shapes, and generated TypeScript types.
- **Why:** later modules can then be built separately and still fit.
- **Files:** `backend/app/schemas/*`, `frontend/src/api/types.gen.ts`, `backend/tests/contract/`
- **Depends on:** T-01
- **Approach:** follow [Database design](DATABASE_DESIGN.md#core-pydantic-models) and the [API specification](API_SPECIFICATION.md). Endpoints may return fixed examples. Model-facing schemas must meet strict-mode rules.
- **Test:** the example JSON validates. Unknown fields fail. `RawClaim` has no status field. CI fails if generated types are out of date.
- **Done when:** every endpoint appears in the OpenAPI page with its final shape.

### T-03: Database (M)

- **Build:** tables, checks, first migration and workspace filtering.
- **Why:** edits must last, and the golden rule needs a last line of defence.
- **Files:** `backend/app/models/*`, `backend/migrations/*`, `backend/app/db.py`
- **Depends on:** T-02
- **Approach:** follow the [table definitions](DATABASE_DESIGN.md#tables). One save function writes a whole result and checks evidence.
- **Test:** against real PostgreSQL. A confirmed client item without evidence is refused. Deleting a project removes all its children.
- **Done when:** migrations apply to an empty database and every check has a test.

### T-04: Working skeleton (M)

- **Build:** paste, wait, and see a result, using a fixed fake analysis.
- **Why:** end-to-end is worth 30 points, so it exists from the start.
- **Files:** `api/projects.py`, `api/deps.py`, `services/projects.py`, `pipeline/runner.py`, and plain frontend routes
- **Depends on:** T-03
- **Approach:** background task, run states, polling and the workspace cookie. No styling yet.
- **Test:** one Playwright test covers paste to result. Another workspace gets 404.
- **Done when:** the full path works locally, and a refresh keeps the result.

### T-05: First deployment (S)

- **Build:** one Docker image on Render, connected to Neon.
- **Why:** finds hosting problems while they are small, and confirms TD-16.
- **Files:** `Dockerfile`, `api/health.py`, `config.py`
- **Depends on:** T-04
- **Approach:** build React, copy it into the Python image, run migrations at release, then start one process.
- **Test:** the browser test passes against the public link.
- **Done when:** a push to main deploys after CI passes. Record memory use.

## Phase 2: Engine

### T-06: Text tools (M)

- **Build:** safe normalising with a position map, sentence boundaries, and the vague-term finder.
- **Why:** evidence depends on exact positions.
- **Files:** `pipeline/lexicon.py`, `pipeline/evidence.py` (matching helpers), `knowledge/vague_terms.yaml`, `frontend/src/lib/textRanges.ts`, a shared examples file
- **Depends on:** T-02
- **Approach:** steps 1 and 3 of the [AI strategy](AI_NLP_STRATEGY.md#step-1-find-vague-terms).
- **Test:** emoji, ₹, curly quotation marks and line breaks give identical results in Python and TypeScript. T18 and T19 pass.
- **Done when:** every example in the shared file agrees in both languages.

### T-07: Model client and prompts (M)

- **Build:** one Groq client with a fallback model per step, and three versioned prompts.
- **Why:** keeps model details in one place.
- **Files:** `llm/client.py`, `llm/prompts/extract_v1.md`, `support_v1.md`, `conflict_v1.md`
- **Depends on:** T-02
- **Approach:** time limits, one retry, fallback, privacy settings, and counts without text. Save sample responses for tests.
- **Test:** simulated timeout, 429, 500 and invalid output each follow the [retry table](TECHNICAL_ARCHITECTURE.md#time-limits-and-retries). Logs contain no request text.
- **Done when:** a real call returns valid output from each of the three models.

### T-08: Choose the model (M, with Yash)

- **Build:** 10 labelled development cases and a comparison of three settings.
- **Why:** confirms TD-07 and TD-20 with evidence.
- **Files:** `eval/cases/dev/*.yaml`, `eval/compare_models.py`, `eval/results/`
- **Depends on:** T-07
- **Approach:** the [comparison rules](AI_NLP_STRATEGY.md#model-comparison-t-08). Yash labels before any run. Confirm that a zero-retention host accepts the schema.
- **Test:** the script produces the same report format each time.
- **Done when:** the decision log records the choice, real numbers, real token counts and real cost.

### T-09: Held-out cases and baseline (L, with Yash)

- **Build:** 20 held-out cases, 24 conflict pairs, 20 planted false claims and the baseline.
- **Why:** improvements can only be proven against a fair comparison.
- **Files:** `eval/cases/test/*.yaml`, `eval/cases/pairs.yaml`, `eval/cases/planted.yaml`, `eval/baseline.py`
- **Depends on:** T-08. Can run beside T-10 to T-14.
- **Approach:** the [data rules](TESTING_STRATEGY.md#data). Label must-ask questions too. The person tuning prompts should not look at these results.
- **Test:** every file validates, and every labelled quote exists in its request.
- **Done when:** all labels are committed **before** the first held-out run.

### T-10: Evidence Lock, Signature feature 1 (L)

- **Build:** extraction, quote location, support check, status rules and blocked claims.
- **Why:** the golden rule.
- **Files:** `pipeline/extract.py`, `evidence.py`, `support.py`, `status.py`
- **Depends on:** T-06, T-08
- **Approach:** steps 2 to 4 and the [status table](AI_NLP_STRATEGY.md#status-rules). Write the status tests before the function.
- **Test:** every rule row, the "only one route to Confirmed" test, F7, F8 and the planted claims.
- **Done when:** all critical development cases have no false confirmation.

### T-11: Decision graph and discovery (M, with Yash)

- **Build:** the YAML graph, loader, walker, absence check and paths.
- **Why:** finds what the client did not say.
- **Files:** `knowledge/decision_graph.yaml`, `loader.py`, `graph.py`, `pipeline/discover.py`
- **Depends on:** T-02. Can run beside T-06 to T-10.
- **Approach:** copy the [reviewed tables](AI_NLP_STRATEGY.md#the-decision-graph). Add a reason and precise keywords to each row. Yash approves every decision.
- **Test:** loops, broken links and unreachable rows stop startup. An unconfirmed concept triggers nothing. The official example activates 17 decisions.
- **Done when:** discovery gives the expected decisions for T1, T4, T10 and T14.

### T-12: Conflict Check, Signature feature 2 (M)

- **Build:** pairing, model review and the change-of-mind rule.
- **Why:** contradictions must not be hidden.
- **Files:** `pipeline/conflicts.py`
- **Depends on:** T-10
- **Approach:** step 5 of the [AI strategy](AI_NLP_STRATEGY.md#step-5-check-conflicts).
- **Test:** T5, T6 and the bakery message. Unknown claim ids from the model are ignored. The model's failure falls back to code-found pairs.
- **Done when:** no critical case settles a conflict silently.

### T-13: Explained Question Ranking, Signature feature 3 (M)

- **Build:** scoring, category limit, wording templates and reasons.
- **Why:** turns findings into a short, useful message.
- **Files:** `pipeline/rank.py`, `knowledge/question_templates.yaml`
- **Depends on:** T-10, T-11, T-12
- **Approach:** step 7 of the [AI strategy](AI_NLP_STRATEGY.md#step-7-rank-questions).
- **Test:** exact scores and order for the official example and the bakery message. Two runs give the same order.
- **Done when:** every question has a reason that a non-technical reader understands.

### T-14: Full pipeline (M)

- **Build:** replace the fake analysis with the real steps, limited mode, notices and usage limits.
- **Why:** the product becomes real.
- **Files:** `pipeline/runner.py`, `services/limits.py`
- **Depends on:** T-04, T-13
- **Approach:** support and conflict calls run together. Save once at the end.
- **Test:** F4, F5, F6 and F10. Limited mode confirms nothing.
- **Done when:** the bakery message works on the deployed site.

### T-15: Editing API (M)

- **Build:** edit, dismiss, confirm, reopen, add, settle conflicts and change project type.
- **Why:** the user has the last word.
- **Files:** `api/items.py`, `api/questions.py`, `services/review.py`
- **Depends on:** T-14
- **Approach:** version checks, and new discovery and ranking after a change, without a model call.
- **Test:** F11 and F12. Wording edits cannot change status. User edits survive a project type change.
- **Done when:** every change endpoint matches its contract.

### T-16: Brief, checklist and question text (M)

- **Build:** the brief builder and export endpoint.
- **Why:** this is what the user takes away.
- **Files:** `services/brief.py`, `api/exports.py`
- **Depends on:** T-15
- **Approach:** the [brief rules](API_SPECIFICATION.md#brief-rules). No model call.
- **Test:** saved expected output for three cases. A generated test shows that nothing unsettled appears without "To be confirmed".
- **Done when:** the output reads well when pasted into an email and a Markdown viewer.

## Phase 3: Interface

### T-17: Design base (M)

- **Build:** tokens, fonts, layout, basic components and notices.
- **Why:** consistent screens with less repeated work.
- **Files:** `frontend/src/styles/*`, `components/*`
- **Depends on:** T-04
- **Approach:** [UI and UX design](UI_UX_DESIGN.md). Client words in serif, interface words in sans-serif.
- **Test:** component tests for keyboard use and names, with axe.
- **Done when:** all button, field, dialog and label states exist.

### T-18: Home and progress (S)

- **Build:** paste box, three samples, privacy note and stage list.
- **Files:** `features/intake/*`, `features/progress/*`
- **Depends on:** T-17
- **Why:** first impression, and the start of every demonstration.
- **Approach:** keep a draft in session storage until submitted.
- **Test:** F1, F2 and a refresh while typing and while analysing.
- **Done when:** a newcomer can submit a sample without help.

### T-19: Review (L)

- **Build:** linked text and findings, conflict panel, blocked panel and editing.
- **Files:** `features/review/*`
- **Depends on:** T-15, T-17. Start earlier against sample data.
- **Why:** the central screen, and the proof of signature features 1 and 2.
- **Approach:** split text into segments from positions. Overlapping marks take the most cautious style: conflict, then Unclear, then Confirmed.
- **Test:** overlaps, emoji, a long request, keyboard selection both ways and F3.
- **Done when:** every action works by keyboard and at 360px wide.

### T-20: Questions (M)

- **Build:** ranked list, reasons, score explanation, preview and copy.
- **Files:** `features/questions/*`
- **Depends on:** T-16, T-19
- **Why:** the proof of Signature feature 3.
- **Approach:** the preview comes from the export endpoint, so there is one version of the text.
- **Test:** including, editing and copying agree with the preview. If clipboard access is refused, the text is selected for manual copying.
- **Done when:** the copied text needs no tidying.

### T-21: Brief and checklist (M)

- **Build:** editable brief, checklist, notes, copy and download.
- **Files:** `features/brief/*`
- **Depends on:** T-16, T-19
- **Why:** the main required output.
- **Approach:** lines are items, so an edit appears in both Review and Brief.
- **Test:** edits appear on both screens and in the copied text.
- **Done when:** acceptance criteria A6, A7, A9 and A10 pass.

### T-22: Finish the interface (M)

- **Build:** project list, deletion, every empty and error state, phone layouts and accessibility fixes.
- **Files:** `features/projects/*`, and small changes elsewhere
- **Depends on:** T-20, T-21
- **Why:** usability and trust.
- **Approach:** work down the [states table](UI_UX_DESIGN.md#states).
- **Test:** browser tests at three widths, axe, and a manual keyboard and screen reader pass.
- **Done when:** section E of the acceptance criteria passes, except user testing.

## Phase 4: Prove and submit

### T-23: Evaluate (M, with Yash)

- **Build:** the scoring script, the baseline comparison and the results.
- **Files:** `eval/run_eval.py`, `eval/results/*`
- **Depends on:** T-09, T-14
- **Why:** 25 points for depth and reliability.
- **Approach:** tune on development cases, freeze the versions, then run held-out cases. Repeat three times for consistency.
- **Test:** check the scoring script on a hand-calculated example first.
- **Done when:** real results are committed, including misses, and failures are grouped by cause.

### T-24: Neo4j-compatible export (S, optional)

- **Build:** a script that writes the decision graph as Cypher.
- **Files:** `tools/export_cypher.py`
- **Depends on:** T-11
- **Why:** shows that the Round 1 graph design is portable.
- **Approach:** generate the file. The product must not depend on it.
- **Test:** it loads into a local Neo4j container with matching counts.
- **Done when:** documented as optional. **Cut this first.**

### T-25: Harden and deploy (M)

- **Build:** security headers, cleanup, usage limits, monitoring and final hosting.
- **Files:** `main.py`, `services/limits.py`, `Dockerfile`
- **Depends on:** T-22, T-23
- **Why:** judges may use the site at any time.
- **Approach:** the [security table](TECHNICAL_ARCHITECTURE.md#security-and-privacy). Stay on the free Render plan, check the wake-up message, and raise the address limit before judging.
- **Test:** all failure cases on the public site, 30 runs in a row, and a test from another device and network.
- **Done when:** sections A, B and D of the acceptance criteria pass on the public link.

### T-26: User testing (M, Yash)

- **Build:** nothing at first. Then fix the most serious problems found.
- **Files:** `docs/USER_TESTING.md`
- **Depends on:** T-25. Earlier informal tests with T-14 are encouraged.
- **Why:** required evidence, and the best check on the graph.
- **Approach:** the [test script](TESTING_STRATEGY.md#user-testing).
- **Test:** repeat the failed task with another person after a fix.
- **Done when:** real sessions are recorded, with changes linked to them.

### T-27: Submission (M, with Yash)

- **Build:** the final README, architecture summary, disclosures, contribution statement, known limits and recorded demo.
- **Files:** `README.md`, `docs/ARCHITECTURE_SUMMARY.md`, `docs/DISCLOSURES.md`, `docs/CONTRIBUTIONS.md`
- **Depends on:** T-26
- **Why:** incomplete submissions may be rejected (rule 13).
- **Approach:** state only what exists. Generate the dependency and licence list from the lock files.
- **Test:** someone else opens every link while signed out and follows the setup steps.
- **Done when:** every box in [acceptance criteria](ROUND2_ACCEPTANCE_CRITERIA.md) is ticked with proof, or listed as a known limit.

---

## Safe stopping points

If time runs out, each of these is a complete state.

| After | What can be submitted |
|---|---|
| T-16 with plain screens | A working tool with all three signature features and basic styling |
| T-21 | The complete product, not fully polished |
| T-25 | The complete product, measured and stable |
| T-27 | The intended submission |

**Always leave time for T-27.** A finished submission of a smaller product beats an unfinished one of a larger product.
