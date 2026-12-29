# Round 2 Acceptance Criteria

The submission is ready when every **Must** below is checked **on the deployed site**, not only on a laptop.

Tick a box only after seeing it work, and add a link to the test, result or screenshot that proves it.

## A. Core workflow (30 points)

- [ ] **A1** A new visitor can paste a request and reach a finished brief without signing in.
- [ ] **A2** The original request appears, unchanged, beside the review.
- [ ] **A3** Every item is Confirmed, Unclear or Missing, and shown in its own section.
- [ ] **A4** Every Confirmed and Unclear item from the client shows an exact quote.
- [ ] **A5** Missing items never show a quote.
- [ ] **A6** The brief contains confirmed details, and everything unsettled is marked "To be confirmed".
- [ ] **A7** The checklist contains only confirmed deliverables, features and design points.
- [ ] **A8** At most five questions appear under "Ask first".
- [ ] **A9** Items and questions can be edited, and edits survive a refresh.
- [ ] **A10** The brief, checklist and questions can each be copied with one action.
- [ ] **A11** All 20 test situations behave as expected, or the exceptions are listed as known limits.

## B. The golden rule

These block release.

- [ ] **B1** No false confirmation in any critical test case.
- [ ] **B2** The database refuses a client-confirmed item without evidence.
- [ ] **B3** No path in the code lets the model set a status.
- [ ] **B4** User-confirmed and user-added lines are always labelled as such.
- [ ] **B5** Project type and date interpretations never appear in the brief as client facts.

## C. The three signature features

- [ ] **C1 Evidence Lock** Measured against its targets, with the baseline beside it.
- [ ] **C2 Conflict Check** Measured on 12 conflicts and 12 near misses.
- [ ] **C3 Explained Question Ranking** Measured against must-ask labels made in advance.
- [ ] **C4** Each can be shown live in under a minute.
- [ ] **C5** The three Round 3 improvements are named in the form, README and PDF with the same wording (15 points).

## D. Technical depth and reliability (25 points)

- [ ] **D1** 30 evaluation runs in a row finish without `failed`.
- [ ] **D2** With both model hosts blocked, limited mode appears and confirms nothing.
- [ ] **D3** All 12 failure cases behave as specified.
- [x] **D4** Unit, integration and browser tests pass in CI. Verified 29 Dec 2026: Backend checks (83 + 7 eval tests), Frontend checks (21 tests + build) and Browser tests (Playwright) all passed at commit `259548a` — [run 52470679288](https://github.com/YSawant772005/Brief_Ready/actions/runs/52470679288).
- [ ] **D5** Every status rule and graph check has a test.
- [ ] **D6** Evaluation results are committed with their version details.
- [ ] **D7** No request text appears in logs.
- [ ] **D8** No secrets appear in the repository history.
- [ ] **D9** Projects can be deleted, and expired ones cannot be read.

## E. Usability (10 points)

- [ ] **E1** The full job works at 360px wide and by keyboard alone.
- [ ] **E2** Automated accessibility checks report no serious problems, and a manual screen reader pass is recorded.
- [ ] **E3** Every loading, empty and error state exists.
- [ ] **E4** User testing is recorded honestly, with the number of people.

## F. Progress against the plan (20 points)

- [ ] **F1** The [progress table](../context/ROUND1_SOLUTION_ANALYSIS.md#progress-against-the-round-1-plan) shows the real state of every Round 1 promise.
- [ ] **F2** Each change from Round 1 has a reason in the decision log.
- [ ] **F3** The commit history shows steady work inside the build window.

## G. Submission items

- [x] **G1** The repository opens for someone who is signed out. Verified 29 Dec 2026: unauthenticated GitHub API reports `visibility: public`, `private: false`, and the Actions page is readable signed out — https://github.com/YSawant772005/Brief_Ready.
- [ ] **G2** The deployed link works from another network and device.
- [ ] **G3** Architecture and main decisions are explained.
- [ ] **G4** APIs, models, datasets, libraries, templates and services are listed with licences.
- [x] **G5** AI assistance is disclosed. Verified 29 Dec 2026: "AI disclosure" table in `README.md`; same record in `context/REQUIREMENTS_AND_CONSTRAINTS.md` and `planning/HANDOFF.md` section 10. Yash still has to confirm the exact session model name and Round 1 deck tools.
- [ ] **G6** Contributions are stated.
- [ ] **G7** Known limits are stated.

## If time runs out

Cut in this order, from first to last:

1. Neo4j-compatible export
2. Merging of near-duplicate claims
3. Markdown download, since copying remains
4. Changing the project type
5. Project list design, keeping plain links and delete

**Never cut** the golden-rule checks, limited mode, evaluation of the signature features, disclosures or deletion.

If a whole signature feature is at risk, reduce its depth, not its existence. For example, Conflict Check can ship with code-found pairs only.
