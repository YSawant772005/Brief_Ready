# Round 1 Solution Analysis

## Verdict

**The product idea is strong and should not change.** The three-level triage, the golden rule and "related nodes are NOT assumed mandatory" are the right foundation, and they match the problem statement closely.

**The engineering needs four corrections:**

1. "Evidence check" only confirmed that a quote exists. It must also confirm that the quote *supports* the claim.
2. Conflict detection was promised on slide 8 but never designed.
3. "Prioritised" questions had no stated method.
4. Neo4j and an embedding model add running parts without adding value at this size.

## Component by component

### Responsive web application: keep, and make specific

| Question | Answer |
|---|---|
| Problem solved | Required by the problem statement |
| Needed for MVP | Yes |
| Alternatives | Streamlit would be faster to start, but text highlighting, linked panes and careful editing are hard to do well in it |
| Cost | Moderate. This is the largest single area of work. |
| Decision | React, TypeScript and Vite, served by the Python application |

### Python backend: keep

| Question | Answer |
|---|---|
| Problem solved | Text processing, model calls, rules, storage |
| Needed for MVP | Yes |
| Alternatives | A single TypeScript codebase would avoid two languages, but the text and evaluation work suits Python, and Round 1 promised it |
| Decision | FastAPI |

### Qwen 3.5: keep, hosted

| Question | Answer |
|---|---|
| Problem solved | Reading informal language, which rules alone cannot do |
| Needed for MVP | Yes |
| Availability | Open weights under Apache 2.0, in sizes from 0.8B to 397B |
| Local use | Not practical on the development laptop or on a small web host |
| Groq, as raised on slide 10 | **Qwen 3.5 is not in Groq's published model list.** Groq offers Qwen3.8-27B, as a preview model. |
| Hosted | Qwen3.5-27B is on OpenRouter, with several providers listing structured output support |
| Cost | About $0.013 per analysis, [estimated](../planning/AI_NLP_STRATEGY.md#cost) |
| Measurable value | Compared with a single-prompt baseline in the evaluation |
| Decision | Qwen3.5-27B through OpenRouter, with Qwen3.8-27B on Groq as fallback |

Newer Qwen versions exist, including 3.8 and 4. Round 1 named 3.5 and it is still available, so it stays the default. A small comparison in task T-08 decides whether 3.8 should replace it. **Age alone is not a reason to switch. Better results on our own cases would be.**

### Python and Pydantic validation: keep, and extend

| Question | Answer |
|---|---|
| Problem solved | Guarantees output structure |
| Needed for MVP | Yes |
| Limitation | A perfectly valid object can still contain a false claim. Structure is not truth. |
| Decision | Keep Pydantic for structure, and add evidence location, support checking and rule-based status |

### Neo4j: keep the graph, leave out the server

| Question | Answer |
|---|---|
| Problem solved | Finding decisions connected to what the client asked for |
| Is a **graph** needed? | **Yes.** Project types, concepts, decisions and dependencies are naturally a graph, and it powers Signature feature 3. |
| Is a **graph database** needed? | **No.** The starter graph has 49 decisions and is read-only while the application runs. Python walks it in memory. |
| Reliability | AuraDB Free pauses after 72 hours of inactivity, and is deleted if left paused for more than 30 days ([Neo4j docs](https://neo4j.com/docs/aura/managing-instances/instance-actions/)). That is a real danger on judging day. |
| Integration cost | A second database, driver, credentials, network failure mode and test setup |
| Review | A YAML file can be read, edited and compared in Git. Database contents cannot. |
| Measurable value | None at this size: the results would be identical |
| Decision | Graph in YAML with an in-memory walker. Neo4j returns in Round 3 **if** a [stated trigger](../planning/ROUND3_ROADMAP.md#when-neo4j-earns-its-place) is met. |

This is the biggest departure from Round 1, so be ready to defend it. The short version: *"The intelligence is the graph, not the server. I built the graph, tested it, and removed a dependency that could fail during judging."*

An optional task (T-24) exports the same graph as a Cypher file, so it can be loaded into Neo4j Browser. It proves the model is portable without making the product depend on it.

### BGE-M3 or E5 embeddings: postpone

| Question | Answer |
|---|---|
| Problem solved | Matching client words to graph concepts |
| Needed for MVP | No |
| Alternative | Give the model the full list of concepts and force it to choose from that list. The list is small enough to fit in the prompt. |
| Cost | BGE-M3 weights are about 2.3 GB, far beyond a 512 MB web service. The small multilingual E5 model is about 470 MB, or 118 MB quantised, but still adds a runtime. |
| Weakness | Similarity is not support. "We need a blog" and "We don't need a blog" score as very similar. |
| Decision | Leave out of Round 2. Reconsider when the graph is too large to list in a prompt. |

## The nine steps

| Step | Verdict | Change |
|---|---|---|
| 1. Paste Request | Keep | Add an optional "date received", so "next Friday" can be read properly |
| 2. Python Clean-up | **Change** | Never clean the stored text. Cleaning breaks quotes. Use a separate matching copy that maps back to the original. |
| 3. Qwen Extraction | Keep | The model proposes claims and quotes only. It never sets a status. |
| 4. Evidence Check | **Strengthen** | Two checks: the quote exists, and the quote supports the claim |
| 5. Graph Discovery | Keep | In memory, triggered by confirmed concepts, and able to explain its path |
| 6. Risk and Gap Scan | **Split** | Vague words, conflicts and missing decisions are different problems with different methods |
| 7. Client Questions | **Change** | Reviewed templates and a visible scoring rule, instead of free model writing |
| 8. Brief and Checklist | Keep | Assembled by code from items |
| 9. Review and Export | Keep | Add "confirm", "dismiss" and an "edited by you" mark |

### Revised order

1. Store the request untouched
2. Find vague terms
3. Extract claims with quotes
4. Locate each quote
5. Check support and conflicts, at the same time
6. Decide status by rule
7. Discover missing decisions
8. Rank questions
9. Review, edit and copy

## Claims in the deck to correct or avoid

| Slide | Wording | Problem | Say instead |
|---|---|---|---|
| 6 | "zero invented scope" | Absolute, and cannot be proven | "Every confirmed item is backed by the client's own words", with the measured error rate |
| 8 | "Ordinary AI Tools ... invent missing details" | Too general | Show the same input in a single-prompt baseline and in BriefReady |
| 11 | "Client project messages stay confidential" | Text is sent to a model provider | Name the provider and its retention terms on the page |
| 14 | "Save hours of back-and-forth" | Not measured | Leave out until user testing supports it |

The deck also has no interviews, surveys or cited research, although Round 1 asked for supporting evidence. [Problem analysis](PROBLEM_ANALYSIS.md#evidence-that-the-problem-is-real) now begins to fill that gap.

## Progress against the Round 1 plan

Round 2 awards 20 points for this. Slide 12 made five promises.

| Round 1 promise for Round 2 | Round 2 plan | Status |
|---|---|---|
| Build web UI and Python backend | Same | Planned |
| Integrate Qwen 3.5 extraction | Same model, hosted | Planned |
| Implement 3-tier classification | Same, but decided by rules | Planned, strengthened |
| Build initial Neo4j graph | Graph built, with the server left out | **Changed, with reasons** |
| Test end-to-end workflow | Same, plus a measured evaluation | Planned, strengthened |

Keep this table updated and include it in the submission. An explained change is progress. An unexplained one looks like a miss.
