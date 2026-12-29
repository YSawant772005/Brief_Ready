# Feature Prioritisation

## How features were chosen

A feature enters Round 2 only if it answers "yes" to one of these:

1. Is it required or suggested by the problem statement?
2. Is it one of the three signature features?
3. Does the workflow break without it?

## Round 2 scope

**Must** features define the submission. **Should** features are cut first if time runs short, starting from the bottom of the list.

| # | Feature | Requirement | Priority |
|---:|---|---|---|
| 1 | Paste a request, with samples | R2 | Must |
| 2 | Original text shown beside the review, with highlights | S1, R5 | Must |
| 3 | Claim extraction | S2 | Must |
| 4 | **Evidence Lock** | S4, R10 | Must |
| 5 | Vague-term detection | S5 | Must |
| 6 | **Conflict Check** | Signature feature 2 | Must |
| 7 | Missing-decision discovery | S6 | Must |
| 8 | **Explained Question Ranking** | S9, R7 | Must |
| 9 | Brief with "To be confirmed" | R3, S7, S8 | Must |
| 10 | Deliverables checklist | R6 | Must |
| 11 | Edit, confirm, dismiss, add | R8 | Must |
| 12 | Copy the brief, checklist and questions | R9 | Must |
| 13 | Limited mode when the model fails | Reliability | Must |
| 14 | Saved projects in the browser's workspace, with delete | Privacy | Must |
| 15 | Change the project type | TD-19 | Should |
| 16 | Download as Markdown | Convenience | Should |
| 17 | Merge duplicate claims beyond exact matches | Quality | Should |
| 18 | Neo4j-compatible graph export | Round 1 continuity | Should |

## Assessment of the twelve suggested possibilities

| Possibility | Problem it solves | Approach and dependencies | Impact | Complexity | Decision |
|---|---|---|---|---|---|
| 1. Multi-stage extraction | One prompt marks its own work | Extract, then check. Needs the model client. | High | High | **Round 2** |
| 2. Evidence-linked classification | Claims cannot be trusted | Positions and rules. Needs 1. | High | High | **Round 2, Signature feature 1** |
| 3. Ambiguity detection | Vague words hide decisions | Word list, with the model judging context | High | Medium | **Round 2** |
| 4. Contradiction identification | Long threads disagree with themselves | Pairing rules, then a model. Needs 1. | High | Medium | **Round 2, Signature feature 2** |
| 5. Missing-decision discovery | Clients forget decisions | Decision graph. Needs 1. | High | Medium | **Round 2** |
| 6. Clarification prioritisation | Too many questions | Scoring over the graph. Needs 4 and 5. | High | Medium | **Round 2, Signature feature 3** |
| 7. Editable requirements | The system can be wrong | Items with user text and version numbers | High | Medium | **Round 2** |
| 8. Dependency and risk visualisation | "Why this question?" | Show one short path in Round 2 | Medium | Low for a path, high for a full map | **Path in Round 2, map later** |
| 9. Completeness indicators | "Can I quote yet?" | Counts, plus the number of key decisions still open | Medium | Low | **Round 2, counts only** |
| 10. Structured brief | Required output | A view of the items. Needs 2. | High | Low | **Round 2** |
| 11. Deliverables and acceptance criteria | Agreement on "done" | Checklist from confirmed items | High for the checklist | Low for the checklist | **Checklist in Round 2, criteria in Round 3** |
| 12. Exportable documents | Use outside the app | Copy and Markdown | High | Low | **Round 2** |

### Why no completeness percentage

"65% complete" would need every possible decision to be known and equally important. Neither is true. Counts are honest: "5 confirmed, 5 unclear, 19 missing. **4 key decisions are still open.**" A key decision is one with importance 5.

### Why acceptance criteria wait

"The page loads in under two seconds" is a commitment the client never made. Generated criteria are suggestions, so they need their own clearly separate status. Round 3 adds that. Round 2 instead asks how the client will judge that the work is finished.

## Not in Round 2

Accounts, teams, client links, integrations, file upload, voice, PDF or Word export, price estimates, languages other than English, model fine-tuning, embeddings, retrieval and a graph database.

If something here seems necessary while building, stop and add it to the [open questions](../context/ASSUMPTIONS_AND_OPEN_QUESTIONS.md) instead of building it.
