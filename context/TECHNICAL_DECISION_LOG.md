# Technical Decision Log

Each entry records a choice, the reason, what was rejected, and what would change it. Add new entries at the end. Do not rewrite old ones: mark them "Superseded by TD-nn".

**Status:** *Accepted* means use it. *Provisional* means a named task must confirm it.

| ID | Decision | Status |
|---|---|---|
| TD-01 | Rules decide status, not the model | Accepted |
| TD-02 | Evidence is stored as positions in untouched text | Accepted |
| TD-03 | Two evidence checks | Accepted |
| TD-04 | Decision graph in YAML, no Neo4j in Round 2 | Accepted |
| TD-05 | No embeddings in Round 2 | Accepted |
| TD-06 | No retrieval (RAG) in Round 2 | Accepted |
| TD-07 | Qwen3.5-27B on OpenRouter, Qwen3.8-27B on Groq as fallback | **Superseded by TD-22** |
| TD-08 | Questions and brief are built without a model | Accepted |
| TD-09 | No numeric confidence scores | Accepted |
| TD-10 | FastAPI and React in one deployable image | Accepted |
| TD-11 | PostgreSQL | Accepted |
| TD-12 | The brief is a view of the items | Accepted |
| TD-13 | Background task with polling | Accepted |
| TD-14 | Anonymous workspaces, no accounts | Accepted |
| TD-15 | No classical NLP library | Accepted |
| TD-16 | Render and Neon hosting, free plans | Provisional, T-05 |
| TD-17 | Limited mode when the model is unavailable | Accepted |
| TD-18 | No full graph visualisation in Round 2 | Accepted |
| TD-19 | Project type is a visible, editable interpretation | Accepted |
| TD-20 | Reasoning mode off by default | Provisional, T-08 |
| TD-21 | SQLite locally, PostgreSQL in production | Accepted |
| TD-22 | Groq's free plan only, with one model per step | Accepted |
| TD-23 | Saved results for the built-in samples | Accepted |

---

### TD-01: Rules decide status, not the model

**Why.** The golden rule is too important to rest on a prompt. A fixed function can be tested on every branch and explained to a judge.
**Rejected.** Asking the model to label each point, which makes it mark its own work.
**Cost.** The rules must be written and maintained.
**Would change if.** Rules proved clearly worse than the model on the held-out cases.

### TD-02: Evidence is stored as positions in untouched text

**Why.** A quote cut from the original by position cannot be misquoted.
**Detail.** Positions count Unicode code points, as Python does. JavaScript counts differently, so emoji would shift highlights. One frontend helper does the conversion, and a test covers it.
**Rejected.** Storing the model's version of the quote. Asking the model for positions, which models do unreliably.

### TD-03: Two evidence checks

**Why.** A real quote can sit beside a false claim: "Build a website" does not support "The client wants a responsive five-page website".
**Method.** Code locates the quote. Code and a separate model call then check support, with the second call seeing only the quote and the claim.
**Cost.** One extra model call.
**Rejected.** Quote matching alone, as in Round 1.

### TD-04: Decision graph in YAML, no Neo4j in Round 2

**Why.** 49 decisions, read-only at runtime, one maintainer. A free AuraDB instance also pauses after 72 hours idle.
**Rejected.** Neo4j AuraDB; self-hosted Neo4j; the NetworkX library, whose current release needs Python 3.12 or newer and whose features are not needed.
**Would change if.** A [Round 3 trigger](../planning/ROUND3_ROADMAP.md#when-neo4j-earns-its-place) is met.
**Full reasoning.** [Round 1 analysis](ROUND1_SOLUTION_ANALYSIS.md#neo4j-keep-the-graph-leave-out-the-server).

### TD-05: No embeddings in Round 2

**Why.** The model picks concepts from a fixed list. Similarity also cannot tell "need" from "don't need".
**Would change if.** The concept list grows past what fits comfortably in the prompt, or concept matching misses its target.

### TD-06: No retrieval in Round 2

**Why.** Retrieval helps when knowledge is too large to supply directly. Ours is not. Past project templates would also introduce details this client never mentioned, which works against the golden rule.
**Would change if.** A reviewed template library exists and its content is used only for questions.

### TD-07: Model and hosts

**Why.** It honours Round 1, has open weights under Apache 2.0, and several hosts support structured output. Groq gives an independent second route.
**Rejected as primary.** Groq's free plan: 8,000 tokens a minute and 100 requests a day for this model, or roughly 33 analyses a day at three calls each. One long request could exceed the per-minute limit. It is also a preview model that Groq may withdraw at short notice.
**To confirm in T-08.** Quality on development cases, and that a zero-retention host with structured output is available.
**Prices and model lists** were checked on 29 December 2026 and will change.

### TD-08: Questions and brief are built without a model

**Why.** Anything a model writes after checking has not been checked. Templates are predictable, free and instant.
**Change from Round 1.** Slide 9 had Qwen drafting questions.
**Cost.** Wording is less tailored. Including the client's own phrase offsets this, and users can edit.
**Would change if.** Testers find the questions unnatural.

### TD-09: No numeric confidence scores

**Why.** Research finds that confidence stated by models is poorly calibrated, often high when accuracy is low ([Wang and Stengel-Eskin, 2025](https://arxiv.org/abs/2509.25532)). "87% confident" would be false precision.
**Instead.** Show the reason: "vague term", "tentative wording", "contradicts another line".

### TD-10: One deployable image

**Why.** One URL, one deployment, no cross-origin setup. FastAPI serves the built React files.
**Rejected.** Next.js with a separate Python service, which means two deployments. Its server rendering brings little to a private workspace.

### TD-11: PostgreSQL

**Why.** Edits must survive a refresh, and free web hosts lose local files on restart. Neon has a free plan.
**Rejected.** SQLite, because of that file loss. MongoDB, because the data is relational. Browser-only storage, because work could not be recovered or measured.

### TD-12: The brief is a view of the items

**Why.** If the brief were a separate document, it could drift from the review. Editing an item updates both.
**Cost.** No free-form rich text editor. Each section allows added lines, and there is a notes field.

### TD-13: Background task with polling

**Why.** Analysis takes many seconds. Polling survives refreshes and poor connections with little code.
**Rejected.** Celery and Redis, which are two more services. Streaming, which is harder to recover.
**Limit.** One server process. A restart interrupts running work, so stale runs are marked failed and can be retried.

### TD-14: Anonymous workspaces

**Why.** Judges and testers can start at once. A random token in a secure cookie identifies the workspace.
**Cost.** Clearing cookies loses access. The page says so.
**Would change if.** Collaboration or client links arrive in Round 3.

### TD-15: No classical NLP library

**Why.** Entity recognition, dependency parsing and role labelling were each [assessed](../planning/AI_NLP_STRATEGY.md#technique-assessment). The model already covers what they would add on short, informal text, and a pipeline would increase memory use.

### TD-16: Hosting

**Why.** Render runs one container simply. Its free service sleeps after 15 minutes and takes about a minute to wake, so the page says "Waking the server". The owner chose free services only.
**Rejected.** Hugging Face Spaces, where new Docker spaces now need a paid plan. Vercel, which would mean separating the Python service.

### TD-17: Limited mode

**Why.** The core workflow is worth 30 points and must not depend on one provider. Without a model, BriefReady can still find vague words, suggest the project type from keywords, and list decisions to consider.
**Rule.** Limited mode **never shows Confirmed items**, and says clearly that it is limited.

### TD-18: No full graph visualisation in Round 2

**Why.** A node diagram looks impressive but answers no user question. "Why am I being asked this?" is a real one, so each question shows its own short path.

### TD-19: Project type is a visible, editable interpretation

**Why.** Deciding that a bakery ordering site is an "online shop" is an inference. It affects which decisions appear, so it is shown as BriefReady's reading, can be changed, and never appears in the brief as a client fact.

### TD-20: Reasoning mode off by default

**Why.** One 2026 study found more reasoning gave only marginal gains in identifying ambiguity ([ClarifyCodeBench](https://arxiv.org/abs/2607.00711)). It also costs time and money.
**Counter-evidence.** Another found that asking for JSON reduces reasoning quality in open-weight models, and that thinking first recovers most of it ([The Format Tax](https://arxiv.org/abs/2604.03616)).
**Resolution.** Test both in T-08 and keep what works on our cases.

### TD-21: SQLite locally, PostgreSQL in production

**Why.** The window is three days. SQLite lets development and tests run without Docker or a network. One `DATABASE_URL` setting switches to PostgreSQL.
**Amends.** TD-11, which rejected SQLite because free hosts lose local files. That still holds for the deployed site.
**Rule.** Use only column types and queries that both support, and run the tests once against PostgreSQL before submitting.

### TD-22: Groq's free plan only, with one model per step

**Why.** The owner wants no paid services. Groq's free limits apply **per model**, so three models give three separate allowances.

| Step | Model | Fallback |
|---|---|---|
| Extract claims | `qwen/qwen3.8-27b` | `openai/gpt-oss-120b` |
| Check support | `openai/gpt-oss-120b` | `openai/gpt-oss-20b` |
| Check conflicts | `openai/gpt-oss-20b` | `openai/gpt-oss-120b` |

**Added benefit.** The checker now comes from a different maker than the extractor, which reduces shared blind spots.
**Limits when checked on 29 December 2026.** Per model: 10 requests and 8,000 tokens a minute, 100 requests and 200,000 tokens a day. At roughly 5,500 tokens per extraction, that is about 36 analyses a day on Qwen, then the fallback.
**Consequences.** Requests are limited to 6,000 characters, one analysis runs at a time, and others wait in a queue.
**Rejected.** OpenRouter, because free use without credit is 50 requests a day and Qwen is not among its free models. Gemini's free tier, because content is used to improve Google's products, which breaks the Round 1 privacy promise. Cerebras, because its trial needs a payment method.
**Risk.** Qwen3.8 is a preview model that Groq may withdraw at short notice.

### TD-23: Saved results for the built-in samples

**Why.** Judges will press the same three samples, which would use up the free allowance.
**How.** The first full live result for a sample is stored and reused, and the page says so. Only the built-in sample texts are ever stored this way.
