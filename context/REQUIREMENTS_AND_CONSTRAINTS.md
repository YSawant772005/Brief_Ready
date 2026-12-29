# Requirements and Constraints

Everything here comes from the [official problem statement](../docs/reference/official_problem_statement.pdf) unless marked otherwise.

## Product requirements

### Stated as required

From the problem statement and expected outcome.

| ID | Requirement |
|---|---|
| R1 | A working website |
| R2 | The user pastes one project request |
| R3 | The user receives a draft brief |
| R4 | Confirmed requirements are separated from unclear wording and missing decisions |
| R5 | The original request is quoted |
| R6 | A deliverables checklist is produced |
| R7 | Questions for the client are produced |
| R8 | The user can edit the result |
| R9 | The user can copy the result |
| R10 | Assumptions are never presented as facts |

"No integrations are required."

### Suggested capabilities

The document calls these "suggested". This plan treats all of them as required.

| ID | Capability |
|---|---|
| S1 | Show the original wording alongside the review |
| S2 | Extract explicit deliverables, features, constraints, dates and responsibilities |
| S3 | Label each point Confirmed, Unclear or Missing |
| S4 | Cite the relevant phrase for Confirmed and Unclear items |
| S5 | Flag vague terms such as "modern", "simple" or "ASAP" |
| S6 | Identify important decisions the request does not settle |
| S7 | Build the brief and checklist from confirmed details only |
| S8 | Mark unresolved fields "To be confirmed" |
| S9 | Suggest a short, prioritised list of questions to copy and send |

## Round 2 submission

| ID | Item | Prepared by task |
|---|---|---|
| D1 | Functional product or MVP | All build tasks |
| D2 | Public or judge-accessible repository | T-01 |
| D3 | Deployed link, package or demonstration | T-05, T-25 |
| D4 | Architecture and explanation of main technical decisions | T-27 |
| D5 | Details of APIs, models, datasets, libraries, templates and services | T-27 |
| D6 | Evidence of user testing or structured feedback, where reasonably available | T-26 |
| D7 | Clear statement of each member's contribution | T-27 |

Task numbers refer to the [Implementation plan](../planning/IMPLEMENTATION_PLAN.md).

## Judging

### Round 2

| Criterion | Points | How this plan answers it |
|---|---:|---|
| Core workflow runs end to end | 30 | Working skeleton deployed first; degraded mode when the model is down |
| Technical depth and reliability | 25 | Two-step evidence checks, rule-based status, measured evaluation |
| Progress against the plan | 20 | [Plan-versus-delivered table](ROUND1_SOLUTION_ANALYSIS.md#progress-against-the-round-1-plan), with reasons for each change |
| The three improvements you named | 15 | Three ambitious, deliverable Round 3 commitments |
| Usability so far | 10 | Paste box on the first screen, no login, one-click copy |

### Round 3

| Criterion | Points |
|---|---:|
| Completeness of the product | 25 |
| The three improvements delivered | 20 |
| Reliability under normal use | 20 |
| Usability and real-world fit | 20 |
| Documentation and roadmap | 15 |

## The three improvements

The Round 2 form settles this. Teams **name three improvements now and are judged in Round 3 "on delivering exactly these three"**. They must be "substantial work on the product". Cosmetic changes do not count.

So the 15 points in Round 2 reward the choice, and the 20 points in Round 3 reward delivery. The recommended three are in the [roadmap](../planning/ROUND3_ROADMAP.md#the-three-improvements-to-name).

## What the Round 2 form asks for

[Submission form](https://forms.gle/2hFyNPk3v1SWsS3w9), read on 29 December 2026. Only the team leader submits, once.

| Field | Note |
|---|---|
| Hackathon name | HackTheFuture, CodeOfDuty or CodePulse |
| Team name, leader and email | Must match Round 1 exactly |
| Link to the working product | "Not a repo, not a video" |
| Source code | **Must be public** |
| Updated project PDF on Google Drive | Shows what shipped and what changed. Open to anyone with the link. |
| Completed features | Only what works in the live link |
| Technology and implementation | Include what was technically hard |
| What changed since Round 1, and why | "Changing direction is not penalised, failing to explain it is" |
| What does not work yet | Be straight. An undisclosed fault "costs you a great deal". |
| Three improvements for Round 3 | One field each: what it is, and what changes for the user |

Test every link in a private window first.

## Competition rules that shape the work

| Rule | What it means here |
|---|---|
| 1, 4: build inside the official window | **No application code until the window is confirmed open.** Substantial early building can mean disqualification. |
| 2: planning may happen earlier | This package is allowed, unless event instructions say otherwise |
| 3: commit history may be inspected | Small, honest, regular commits |
| 5, 10: respect licences | Record every dependency and its licence |
| 6: disclose templates, boilerplate and earlier code | List scaffolding tools and component libraries |
| 7: disclose significant AI tools and AI-generated components | See below |
| 9, 17: no false or misleading claims | Report real measurements, including poor ones |
| 16: explain and justify on request | You must understand the code, not only possess it |

## AI disclosure record

Keep this current. Copy it into the submission.

| Tool | Used for | Status |
|---|---|---|
| Claude Opus 5.6, in OpenCode | Research, architecture and all documents in `context/` and `planning/`, including the starter decision graph and the visual mockup | Used |
| OpenCode coding agent, session model `DeepSeek V4.1 Flash 1214 Free` (provider `opencode`) | Round 2 application code, tests, deployment files, README and handoff notes. Anthropic subagents were unavailable (credit balance too low). **Yash should confirm the exact model name in session history.** | Used |
| Claude Sonnet 5.6 | Orchestrator and four coding agents planned for application code | **Not used** (Anthropic API credit balance too low) |
| AI-written evaluation cases | Draft expected labels in `eval/cases/` | Written by an AI assistant; **not human-reviewed** (`reviewed_by: null`) |
| Qwen3.8-27B, GPT-OSS 120B and GPT-OSS 20B, on Groq | Analysing requests inside the running product | Configured; live runs pending a Groq key |
| Tools used to make the Round 1 deck | Not known to the planner | **Yash to complete** |

## Working constraints

| Constraint | Effect |
|---|---|
| One developer | Few moving parts, one deployable unit, one language per layer |
| No GPU | Hosted model |
| Client messages are private | Short retention, no request text in logs, providers that do not retain data |
| **Free services only** | Groq, Neon and Render free plans, with a daily usage cap |
| Deadline not stated | Tasks are ordered so that stopping early still leaves a working product |

## Limits chosen for the product

These are design choices, not official requirements.

| Limit | Value | Reason |
|---|---|---|
| Request length | 10 to 6,000 characters | Fits one analysis within the free per-minute allowance |
| Language | English in Round 2 | Word lists and evaluation cases are English |
| Project kinds | Website, online shop, web app, mobile app, design-only, and a general fallback | Enough to show context-awareness while remaining reviewable by one person |
| Retention | 30 days, or immediate deletion by the user | Keeps private data for no longer than needed |
