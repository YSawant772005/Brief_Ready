# Implementation Tracker

The real state of the build. **"Done" means built, tested and committed.** Update it whenever a phase changes.

Last updated: 29 December 2026, 11:50 IST

## Who builds what

One orchestrator (Claude Sonnet 5.6) owns the contracts, review and integration. Four Claude Sonnet 5.6 agents each own separate folders.

**To confirm before submitting:** the [AI disclosure record](../context/REQUIREMENTS_AND_CONSTRAINTS.md#ai-disclosure-record) names Claude Opus 5.6 for planning, based on the owner's intended setup. Check the model shown in the OpenCode session history and correct it if it differs.

| Agent | Owns | State |
|---|---|---|
| Engine | `backend/app/pipeline`, `llm`, `knowledge` | Building |
| API and storage | `backend/app/api`, `services`, `models`, deployment files | Building |
| Interface | `frontend/` | Building |
| Evaluation | `eval/` | Building |

## Phases

| Phase | Tasks | State |
|---|---|---|
| 0. Permission and access | T-00 | Window open. **Waiting for the Groq key and the Neon and Render accounts.** |
| 1. Foundations | T-01 to T-05 | Contracts, settings and pinned packages done. Database and API being built. Not deployed. |
| 2. Engine | T-06 to T-16 | Being built |
| 3. Interface | T-17 to T-22 | Being built |
| 4. Prove and submit | T-23 to T-27 | Evaluation tools being built. **Nothing measured yet.** |

## Capabilities asked for in the owner's Round 2 brief

| Owner's name | In the documents and code | State |
|---|---|---|
| Evidence Intelligence and Traceability Engine | Evidence Lock | Being built |
| Contradiction and Ambiguity Intelligence | Conflict Check and vague-term detection | Being built |
| Context-Aware Gap Discovery Engine | Decision graph and Explained Question Ranking | Being built |
| Clarification questions, optional answers | Questions screen | Being built |
| Editable brief and checklist | Brief screen and export | Being built |

## Changes made since the plan was approved

| Change | Reason |
|---|---|
| Free services only: Groq, Neon, Render | Owner's decision, 29 Dec |
| Three open models, one per step | Free limits apply per model, and a different maker checks the extractor |
| The client's message is the only input. "Date received" removed from the screen. | Owner's minimum-input principle |
| Contradiction, possible contradiction and schedule risk are separate | Owner's brief: not every tension is a contradiction |
| Non-functional requirements are their own category | Owner's brief |
| Brief gathers open points in one "Unresolved decisions" section | Owner's suggested structure |
| Notes are optional when answering | Less typing |

## Known limits

- No live model call has been made yet.
- Evaluation cases are written and labelled by an AI assistant and need Yash's review.
- No user testing has taken place.
