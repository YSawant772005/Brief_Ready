# Project Context

**Read this first.** It is the shortest complete picture of BriefReady. Other files hold the detail.

## What BriefReady is

BriefReady is a website where a freelancer or small team pastes one informal client request and gets back a draft project brief. The brief separates what the client actually said from what is vague and what nobody has decided.

**Golden rule: never present an assumption as a confirmed client requirement.**

Everything in the design serves that rule. If a feature, prompt or shortcut conflicts with it, the rule wins.

## The situation

| Fact | Value | Source |
|---|---|---|
| Participant | Yash Ramesh Sawant, solo, Team HAT-TRICK | Round 1 deck, slides 1 and 13 |
| Stage | Qualified for Round 2, "The Build" | User |
| Round 1 output | 15-slide proposal, no code | Deck, slide 12 |
| Repository | `github.com/YSawant772005/Brief_Ready`, empty when audited on 29 Dec 2026 | [Audit](EXISTING_REPOSITORY_AUDIT.md) |
| Build window | 29 Dec 2026, 10:00 IST to **1 Jan 2027, 10:00 IST** | Organiser's message, relayed by Yash |
| Planning model | Claude Opus 5.6 | User |
| Building model | Claude Sonnet 5.6 | User |

## Authority order

When two sources disagree, the higher one wins.

1. [Official problem statement](../docs/reference/official_problem_statement.pdf)
2. [Requirements and constraints](REQUIREMENTS_AND_CONSTRAINTS.md), which restates it as numbered requirements
3. [Technical decision log](TECHNICAL_DECISION_LOG.md)
4. The files in `planning/`
5. [Round 1 presentation](../docs/reference/round1_presentation.pdf), the original vision, now amended by the decision log

## Vocabulary

Use these words exactly, in code, UI and documents.

| Term | Meaning |
|---|---|
| **Request** | The original pasted client text. Never altered after submission. |
| **Claim** | One atomic statement the model proposes, before it has been checked |
| **Evidence** | An exact slice of the request, stored with its start and end position |
| **Item** | A claim or missing decision after checking. This is what the user sees. |
| **Confirmed** | The client said it firmly, the quote exists, and the quote supports the statement |
| **Unclear** | The client mentioned it, but it is vague, tentative, conditional, contradictory or not fully supported |
| **Missing** | A relevant decision the request never mentions. It has no quote, because there is nothing to quote. |
| **Blocked claim** | A claim that failed the evidence checks. Kept for transparency, never shown as a requirement. |
| **Decision** | Something a project of this kind normally needs settled, such as who supplies the text |
| **Concept** | A feature the client may mention, such as online ordering, that brings its own decisions |
| **Decision graph** | The curated map linking project types, concepts and decisions |
| **To be confirmed** | How Unclear and Missing items appear in the brief |

## How it works in one paragraph

The request is stored untouched. Qwen reads it and proposes claims with quotes. Python finds each quote in the original text. A second model call checks whether each quote supports its claim, while a third looks for contradictions. Fixed rules, not the model, then decide Confirmed or Unclear. The decision graph works out what is Missing, and a scoring rule picks the questions worth asking first. The user edits, confirms or dismisses items, then copies the brief, checklist and questions.

**The model proposes. The rules decide. The user has the last word.**

## The three signature features of Round 2 (frozen)

1. **Evidence Lock:** every claim passes two checks, that the quote is real and that it supports the claim.
2. **Conflict Check:** contradictions and changes of mind are found and shown with both quotes.
3. **Explained Question Ranking:** the most useful questions come first, each with its reason.

These are **not** the "three improvements" the judges ask for. Those are named now and delivered in Round 3: see the [roadmap](../planning/ROUND3_ROADMAP.md#the-three-improvements-to-name).

Full definitions are in [Solution strategy](../planning/SOLUTION_STRATEGY.md#the-three-signature-features).

## Selected stack

| Layer | Choice |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, Radix primitives, TanStack Query |
| Backend | Python, FastAPI, Pydantic v2, SQLAlchemy, Alembic |
| Model | Groq free plan: Qwen3.8-27B extracts, GPT-OSS 120B checks support, GPT-OSS 20B checks conflicts |
| Knowledge | Decision graph in YAML, traversed in Python. No graph server in Round 2. |
| Database | PostgreSQL (Neon hosted, Docker locally) |
| Deployment | One Docker image on Render serving both API and website |

## Status

| Work | State |
|---|---|
| Planning package | Complete |
| Application code | In progress. See the commit history. |
| Tests, evaluation results, user feedback | **None exist yet.** Every number labelled "target" is a goal, not a result. |

Update this table as work is finished. Mark something done only after it has been built and tested.
