# BriefReady

**See what your client actually said.**

BriefReady turns one informal project request into an honest draft brief. It separates what the client confirmed from what is vague or missing, proves each confirmed point with the client's own words, and suggests the questions to ask next.

> **Golden rule:** never present an assumption as a confirmed client requirement.

## Status

**Round 2 build in progress.** The official window runs from 29 December 2026, 10:00 IST to 1 January 2027, 10:00 IST.

## The three signature features

1. **Evidence Lock:** each confirmed line passes two checks, that its quote is real and that the quote supports it.
2. **Conflict Check:** contradictions and changes of mind are found and shown with both quotes.
3. **Explained Question Ranking:** the most useful questions come first, each with its reason.

[Full definitions and success criteria](planning/SOLUTION_STRATEGY.md#the-three-signature-features)

## Reading order for coding agents

Read these before writing any code:

1. [Project context](context/PROJECT_CONTEXT.md): the whole picture, and the vocabulary to use
2. [Requirements and constraints](context/REQUIREMENTS_AND_CONSTRAINTS.md): what the competition asks for
3. [Solution strategy](planning/SOLUTION_STRATEGY.md): the product and its three signature features
4. [Technical architecture](planning/TECHNICAL_ARCHITECTURE.md): how the parts fit
5. [Implementation plan](planning/IMPLEMENTATION_PLAN.md): the tasks, in order

Then open these when a task needs them:

| Working on | Read |
|---|---|
| Model, prompts, rules or decision graph | [AI and NLP strategy](planning/AI_NLP_STRATEGY.md) |
| Tables or data models | [Database design](planning/DATABASE_DESIGN.md) |
| Endpoints or export text | [API specification](planning/API_SPECIFICATION.md) |
| Any screen | [UI and UX design](planning/UI_UX_DESIGN.md), [Wireframes](planning/WIREFRAMES.md), [visual reference](planning/design-reference/workspace.html) |
| Tests, evaluation or the demo | [Testing strategy](planning/TESTING_STRATEGY.md) |
| What is actually built | [Implementation tracker](planning/IMPLEMENTATION_TRACKER.md) |
| Checking that work is finished | [Acceptance criteria](planning/ROUND2_ACCEPTANCE_CRITERIA.md) |
| Whether something is in scope | [Feature prioritisation](planning/FEATURE_PRIORITISATION.md) |
| Why a choice was made | [Decision log](context/TECHNICAL_DECISION_LOG.md) |
| Anything uncertain | [Assumptions and open questions](context/ASSUMPTIONS_AND_OPEN_QUESTIONS.md) |

Background:

- [Problem analysis](context/PROBLEM_ANALYSIS.md)
- [Round 1 analysis](context/ROUND1_SOLUTION_ANALYSIS.md)
- [Repository audit](context/EXISTING_REPOSITORY_AUDIT.md)
- [Round 3 roadmap](planning/ROUND3_ROADMAP.md), which is **out of scope** for Round 2

## Folders

| Folder | Holds |
|---|---|
| `docs/reference/` | The original PDFs. Never edit. |
| `context/` | What is true: the problem, rules, decisions and unknowns |
| `planning/` | What to build, and how |

If two documents disagree, follow the [authority order](context/PROJECT_CONTEXT.md#authority-order) and fix the lower one.

## AI assistance

Claude Opus 5.6 produced this planning package. The full record is in [Requirements and constraints](context/REQUIREMENTS_AND_CONSTRAINTS.md#ai-disclosure-record).

## Author

Yash Ramesh Sawant, Team HAT-TRICK (solo)
