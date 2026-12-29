# Round 3 Roadmap

**Nothing here is built or promised as part of Round 2.**

## Where Round 3 goes

Round 2 answers: *what did this one message really say?*

Round 3 answers: *how do we reach agreement?* BriefReady moves from checking a message to carrying the conversation until nothing important is assumed.

## The three improvements to name

The Round 2 form asks for three, and Round 3 is judged on "delivering exactly these". Recommended:

| # | Improvement | What changes for the user |
|---:|---|---|
| 1 | **Client Answer Link** | The client opens a private link, answers the questions and approves the brief. Answers pass through the same evidence checks. |
| 2 | **Two Readings** | The client sees two different projects that both match their own words, and taps the one they meant |
| 3 | **Living Brief** | Later messages are added to the project, showing what is new, changed or now in conflict |

They tell one story: *ask, show, and keep the agreement honest*. Improvement 1 is the base for the other two.

**Not promised:** Cost of Silence, acceptance criteria and specialist packs. They are extras if time remains.

## Two tracks

| Track | Purpose |
|---|---|
| **A. Deepen** | Make the Round 2 signature features more reliable, with before-and-after numbers. "Reliability under normal use" is worth 20 points. |
| **B. Extend** | Deliver the three named improvements, also worth 20 points |

## Three clear scopes

| Delivered in Round 2 *(planned)* | Planned for Round 3 | Longer-term vision |
|---|---|---|
| One pasted request | Client replies and a full history | Email, chat and project tool connections |
| Evidence Lock | Errors studied and reduced | Models tuned on consented examples |
| Conflict Check in one message | Conflicts across messages | Ongoing monitoring during a project |
| Question ranking with set weights | Weights checked against real choices | Learned ranking |
| General decision graph | Reviewed specialist packs | Community and agency graphs |
| User records answers by hand | **Client answers through a link** | Shared team workspaces |
| Written questions | **Two Readings:** sketches the client chooses between | Sketches for apps and other project types |
| Shows which key decisions are open | Cost of Silence, using the user's own prices | Estimates from consented past projects |
| Checklist of deliverables | Suggested acceptance criteria | Contract support |

## Track A: deepen the signature features

| Feature | Round 3 work | Proof |
|---|---|---|
| **Evidence Lock** | Study every false confirmation from Round 2. Test a different model family for the second check, to reduce shared blind spots. | False-Confirmed Rate before and after, on a larger set |
| **Conflict Check** | Compare across several dated messages, and use dates to understand changes | Recall and false alarms on multi-message cases |
| **Question Ranking** | Compare the order with what users actually include, remove and move | Agreement with user choices, before and after |

Also: a larger evaluation set, a second labeller, load testing, a full accessibility review and a security review.

## Signature idea: Two Readings

*Your words describe both of these projects. Which one did you mean?*

Clients skip written questions because they do not see why they matter. So **show the misunderstanding instead of describing it**.

BriefReady takes the confirmed facts and builds two simple sketches of the project. Both fit everything the client said, yet they differ on the open decisions. For "Build a modern website quickly", one might be a single dark page with a contact form, and the other a light eight-page site with a blog.

The client opens the link from B1 and taps the version they meant, one difference at a time. Each tap answers a question.

| | |
|---|---|
| **Problem solved** | People recognise what they want more easily than they can describe it. This is an assumption to test with users. |
| **How it works** | Each decision in the graph gains two to four reviewed options, such as "one page" or "several pages". Code picks two sets of options that fit the confirmed facts and differ on the highest-ranked open questions. Fixed templates draw the sketches. |
| **Role of the model** | None in choosing or drawing. The sketches stay predictable and invent nothing outside the reviewed options. |
| **Research link** | Models often build different things from one ambiguous requirement ([Orchid](https://arxiv.org/abs/2604.21505)), and [ClarifyGPT](https://arxiv.org/abs/2310.10996) uses disagreement between solutions to detect ambiguity. Two Readings turns that disagreement into something a client can see. |
| **Golden rule** | Every difference is labelled "Not decided". Nothing is Confirmed until the client taps it, and the tap is stored as their answer. "Neither" and "Not sure" are always offered. |
| **Why not Round 2** | It needs trusted confirmed items, reviewed options and the client link |
| **Depends on** | Evidence Lock, Question Ranking, B1 |
| **Complexity** | High. Start with websites and five decisions: pages, style, content, features and payment. |
| **Measure** | Questions answered, and time taken, compared with a plain text list |
| **Demonstration** | A judge acts as the client on a phone. Each tap turns an open line into a confirmed one on the main screen, and the two sketches become one. |

### Companion idea: the Cost of Silence

*This unanswered question is worth ₹15,000.*

The freelancer enters their **own** price for each option, such as ₹5,000 for card payments. BriefReady adds up the cheapest and dearest combinations that still fit, giving an honest range such as "₹30,000 to ₹85,000". Every answer narrows it, and each question shows how much of the range it controls.

| | |
|---|---|
| **Problem solved** | Quoting before the scope is known |
| **Golden rule** | BriefReady never suggests a price. Every figure comes from the user, and options without a price are listed as "not priced". |
| **Depends on** | The same decision options as Two Readings |
| **Complexity** | Medium |
| **Measure** | Whether testers would change a quote after seeing the range |
| **Privacy** | Prices are never shown to the client |

The rupee figures above are examples, not data. No survey of competing products has been done, so do not claim that either idea is unique.

## Track B: extend the product

### B1. Client answer link (lead feature)

| | |
|---|---|
| **What it does** | The user sends a private link. The client answers the chosen questions without an account, and approves the final brief. |
| **Problem solved** | Copying questions out and answers back loses the link between them |
| **Why not Round 2** | It needs outside access, link security and notifications, and the core must be trusted first |
| **Needs** | Expiring links, a second role, and answers stored as evidence in their own right |
| **Depends on** | Round 2 questions, items and provenance |
| **Complexity** | Medium to high |
| **Impact** | High. The brief becomes something both sides have agreed. |
| **Demonstration** | One phone acts as the client. An answer turns an Unclear line into a Confirmed one on the main screen. |

**An answer is not automatically clear.** "Soon" is still vague, so replies pass through the same Evidence Lock.

### B2. Living brief

| | |
|---|---|
| **What it does** | Later messages are added to a project. BriefReady shows what is new, changed or now in conflict. |
| **Problem solved** | Scope creep usually arrives one message at a time |
| **Why not Round 2** | The official task is one pasted request |
| **Needs** | Several dated sources per project, version comparison, and matching of old and new claims |
| **Depends on** | Conflict Check, B1 storage of several sources |
| **Complexity** | High |
| **Impact** | High. It answers the exact stories in the [problem analysis](../context/PROBLEM_ANALYSIS.md#what-freelancers-say). |
| **Demonstration** | Add "could we also have star ratings?" and see it appear as new scope since the approved version |

### B3. Suggested acceptance criteria

| | |
|---|---|
| **What it does** | Offers testable "done when…" statements for confirmed items. The user or client must accept each one. |
| **Problem solved** | "Finished" means different things to each side |
| **Why not Round 2** | Suggestions are not client facts, and need their own separate status |
| **Needs** | A fourth state, "Suggested", which can never appear as Confirmed, plus reviewed patterns |
| **Depends on** | Reliable confirmed items, and ideally B1 for approval |
| **Complexity** | Medium |
| **Impact** | Medium to high |
| **Demonstration** | "Contact form" suggests "A test message reaches the owner's inbox". The client accepts it. |

### B4. Specialist decision packs

| | |
|---|---|
| **What it does** | Adds deeper, reviewed graphs for areas such as clinics, restaurants or education |
| **Problem solved** | General questions miss what experts know to ask |
| **Why not Round 2** | Needs review by people who know each field |
| **Needs** | An editing and review process, and possibly embeddings or Neo4j |
| **Depends on** | User testing of the first graph |
| **Complexity** | Medium for the software, high for the knowledge |
| **Impact** | High within each field |
| **Demonstration** | The same clinic message with and without the pack |

### Suggested order

1. B1, the Client Answer Link, because the other two build on it
2. B2, the Living Brief
3. Two Readings, for websites only at first
4. Track A alongside all three
5. The Cost of Silence, B3 and B4 only if time remains

## Ideas considered

| Idea | Position | Reason |
|---|---|---|
| Conversational requirement gathering | Longer term | A chat hides the overview. B1 collects answers with less risk. |
| Import from email, Slack or WhatsApp | Longer term | Pasting works. Each connection brings approval and privacy work. |
| Export to Jira, Linear or Notion | Longer term | Build when users ask for it |
| Automatic project estimates | Longer term | A wrong estimate costs the user money. It needs real past data. The Cost of Silence avoids this by using only the user's own prices. |
| RAG over reviewed templates | Research | May help form questions. Must never add content to a brief. |
| Team review | Longer term | Needs accounts and roles |
| Learning from past projects | Longer term | Needs consent, anonymity and many projects |
| Analytics | Longer term | Little to analyse yet |
| Fine-tuning | Longer term | Needs hundreds of reviewed, consented examples |
| Continuous monitoring | Longer term | B2 is the first step |

## When Neo4j earns its place

Bring it in when **at least one** of these is true:

1. The graph passes about 1,000 nodes and in-memory search becomes a measured problem.
2. Several people need to edit the graph at the same time, while the product runs.
3. A needed question is awkward in Python but natural in Cypher, such as finding patterns across many projects.

Specialist packs (B4) may trigger the second. Until then, the graph remains a reviewed file.

## When embeddings earn their place

1. The concept list no longer fits comfortably in the prompt, **or**
2. Concept matching misses its target, and a test on the same cases shows that embeddings improve it.

Start with a small model. BGE-M3 needs about 2.3 GB for its weights alone.

## Longer-term vision

BriefReady could become the **shared record of what was agreed** between clients and builders. It would start at the first message and stay useful until delivery.

Its lasting value would be the reviewed decision graph and a trusted history of evidence. Both are harder to copy than a prompt.

Business ideas to test, none of them validated:

- A free tier for a few projects each month
- A paid tier for freelancers, with client links and history
- An agency tier with shared graphs, templates and roles

## Risks

| Risk | Response |
|---|---|
| New features weaken trust | The same evidence rules apply to every new source |
| Client links expose private data | Expiry, limited content, easy cancellation and a security review |
| Too much scope for one person | Deliver the three named improvements before anything else |
| Round 2 feedback points elsewhere | Revise this file. Evidence outranks the plan. |
