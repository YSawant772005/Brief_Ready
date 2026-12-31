# Evaluation

This folder measures the product against labels fixed **before** running it, and compares BriefReady with a single-prompt baseline using the same extractor model.

**Current state:** **10 dev cases** (`eval/cases/dev/dev01..dev10.yaml`) and **24 conflict/near-miss cases** (`eval/cases/conflicts/c01..c12.yaml`, `nm01..nm12.yaml`) exist and have been run live against Groq (results saved in `eval/results/20261229T154314Z-dev-both.json` and `eval/results/20261229T155043Z-conflicts-briefready.json`). Every case is marked `reviewed_by: null` and needs Yash to review it before it counts as human ground truth. Held-out and planted-false-claim sets are not built yet.

## Run

From the repository root (with backend dependencies installed and `GROQ_API_KEY` in `.env`):

```powershell
# Development set, BriefReady + baseline
backend\.venv\Scripts\python eval\run_eval.py --set dev --logic both
# Conflict set
backend\.venv\Scripts\python eval\run_eval.py --set conflicts --logic briefready
# Held-out set, once prompts are frozen
backend\.venv\Scripts\python eval\run_eval.py --set heldout --logic both
```

Commit the code first so the cache key matches the commit, or pass `--no-cache`. Raw model outputs are cached in `eval/.cache/` (gitignored); results are written to `eval/results/<UTC stamp>-<set>-<logic>.json` and should be committed. Limited-mode BriefReady runs are never cached and stop the run unless `--allow-limited` is passed (use that for D2 evidence only).

Unit tests for the validator and scoring:

```powershell
backend\.venv\Scripts\python -m pytest eval\tests -q -p no:warnings
```

## Sets and sufficiency

| Set | Folder | Target size (plan) | What it measures |
|---|---|---|---|
| Development | `eval/cases/dev/` | 10 | Writing prompts and choosing models/weights. Cases may be edited after seeing results, and then are no longer a fair test of held-out data. |
| Held-out | `eval/cases/heldout/` | 20 | Final measurement only. Do not tune prompts on these. |
| Conflicts | `eval/cases/conflicts/` | 12 real conflicts + 12 near misses | C2: conflict recall (target ≥ 80%) and near-miss false alarms (target ≤ 20%). Mark near misses `near_miss: true`. |
| Planted false claims | not built yet | 20 | Evidence Lock without extraction. |

Current draft count: **10 dev cases** and **24 conflict/near-miss cases** (`reviewed_by: null`). Held-out and planted-false-claim sets still need to be written, and all cases need human review.

## Case format

```yaml
# Written and labelled by an AI assistant (OpenCode session, Round 2). Needs human review by Yash.
reviewed_by: null          # set to "Yash ..." only after real review
id: dev01                  # must match the file name
title: Short title
critical: true             # optional; used for reporting critical cases
near_miss: false           # optional; true for conflict near misses
text: |-
  The client's message (10..6000 characters). Quotes below must appear in it exactly.
claims:
  - {id: c1, category: deliverable, status: confirmed, statement: "...", quotes: ["exact words"]}
vague_terms: [modern, soon]
missing: [purpose, deadline]       # decision ids from the graph
must_ask: [deadline, purpose]      # decision ids expected in the top five
conflicts: []                       # or [{nature: contradiction, quotes: ["phrase A", "phrase B"]}]
```

Run `eval/cases.py` validation before committing a case; it checks required keys, categories, statuses, exact quotes and file/ID agreement.

## Matching and metrics

- **Claim matching:** a predicted item matches a labelled claim when the category is the same and their quote spans overlap in the original text. Greedy one-to-one by overlap. Predicted vague-flag items (`vague:*`), conflict-summary items (`conflict:*`), graph-missing items and graph "mentioned, not resolved" items are excluded from claim matching and scored separately.
- **False-Confirmed Rate:** predicted `confirmed` client claims that do not match a labelled `confirmed` claim, divided by all predicted `confirmed` claims. Target ≤ 2%, 0 in critical cases.
- **Evidence validity:** confirmed/unclear items with at least one valid span and no invalid quote, and valid spans divided by all quotes. Any quote on a Missing item is counted as a violation. BriefReady quotes come from code-located spans, so this checks the invariant; for the baseline it catches invented quotes.
- **Vague terms:** `vague:*` items' span text against labelled terms (case-insensitive containment; approximate).
- **Missing decisions:** `concept_id` of `missing` items against labelled `missing` decision ids.
- **Must-ask in top five:** mapped concept IDs of `ask_first` questions (top five by rank) against labelled `must_ask`.
- **Conflicts:** predicted conflict matches a label when its nature matches (if labelled) and its two sides overlap the two labelled quotes. On `near_miss: true` cases every predicted conflict is a false alarm.
- **Baseline:** one fair prompt (`eval/baseline_prompt.md`) asks the same extractor model for confirmed/unclear/missing points with quotes. It has no graph labels, so missing/vague/must-ask/conflict metrics are only reported for BriefReady. Baseline quote spans are located by exact search; an invented quote gets no span, an invalid quote and cannot match a claim.
- **Not measured by this runner yet:** consistency across repeated runs (run with `--repeat` is not implemented), structure-valid-at-first-attempt (the client retries internally), 30-run stability (D1 should be scripted separately with `--repeat` or a loop), and planted false claims.

Metrics are always reported with counts (for example `3 of 40 (7.5%)`). Report weak results honestly.

## Rules

- Fix labels before running. Do not edit a case after seeing results unless you relabel it as development data and say so.
- Never use real client messages without consent; remove personal details.
- Report the real commit, model names, prompt versions, graph version and case count from the result JSON.
- AI-written cases are **not** human ground truth until `reviewed_by` names the reviewer.
