# Solution Strategy

## Product position

**BriefReady is a checker, not a writer.** Other tools can write a brief. BriefReady shows which parts of it the client actually said.

Its technical identity in one line: **the model proposes, rules decide, and every confirmed line can prove itself.**

## Principles

0. **Ask for one thing only: the client's message.** Missing details are what BriefReady finds, not what it demands. Answers are always optional.
1. **Absence is information.** What the client did not say is shown as plainly as what they did.
2. **Fail towards doubt.** If a check cannot run, the item becomes Unclear, never Confirmed.
3. **Show the reason, not a score.** "Contradicts another line" helps. "72%" does not.
4. **Short beats complete.** Five good questions get answered. Twenty get ignored.
5. **The user outranks the system.** They can correct anything, and the correction is labelled as theirs.

## Product flow

```mermaid
flowchart LR
    A[Paste request] --> B[Review what was said]
    B --> C[Choose questions]
    C --> D[Copy questions to client]
    B --> E[Edit brief and checklist]
    E --> F[Copy brief]
    D -. client replies, user confirms items .-> B
```

In Round 2 the user carries the client's answer back by hand, using **Mark as confirmed**. A client-facing link is the lead Round 3 feature.

---

# The three signature features

| Feature | Full name |
|---|---|
| Evidence Lock | Evidence Intelligence and Traceability Engine |
| Conflict Check | Contradiction and Ambiguity Intelligence |
| Explained Question Ranking | Context-Aware Gap Discovery Engine |

These make Round 2 stand out. They are separate from the three improvements promised for [Round 3](ROUND3_ROADMAP.md#the-three-improvements-to-name).

**Frozen.** Names and success criteria may not change once building starts. Add any unavoidable change to the [decision log](../context/TECHNICAL_DECISION_LOG.md).

Every target below is a goal. **No measurements exist yet.** Metrics are defined in [Testing strategy](TESTING_STRATEGY.md#metrics).

## Signature feature 1: Evidence Lock

*Every confirmed line must prove itself twice.*

| | |
|---|---|
| **Round 1 limitation** | The evidence check only "validates against original wording". It can prove that a quote exists, but not that it supports the claim. A real quote beside an exaggerated claim would pass. |
| **What changes** | Two checks. **Check 1:** is this quote really in the request? **Check 2:** does it support the whole statement? Fixed rules then set the status. |
| **Expected benefit** | Fewer assumptions shown as facts, which is the product's central promise |
| **Complexity** | High. This is the core of the engine. |

**How it works**

1. The model returns claims with quotes and never a status.
2. Code finds each quote in the original and stores its position. No match means the claim is blocked.
3. Code looks for numbers, dates, money and names in the claim that are absent from the quote.
4. A second model call sees only the claim and its quote, and answers *supported*, *partly supported* or *not supported*.
5. A [rule table](AI_NLP_STRATEGY.md#status-rules) decides Confirmed, Unclear or Blocked.
6. Blocked claims stay visible in a "Blocked by evidence checks" panel.

**Success criteria**

| Measure | Target |
|---|---|
| Displayed quotes that exactly match the request | 100%, guaranteed by design and tested |
| Confirmed items that are not truly supported | At most 2%, and none in the critical cases |
| Compared with the single-prompt baseline | Lower rate on the same cases |
| Planted false claims stopped | At least 90% of 20 |

**Test cases**

| Input claim and quote | Expected |
|---|---|
| "A website is needed", quoting "Build a … website" | Confirmed |
| "A five-page website is needed", quoting "Build a … website" | Not Confirmed: "five" is absent |
| "Payment by card", quoting text that is not in the request | Blocked |
| "A blog is needed", quoting "Maybe a blog later" | Unclear, tentative |
| "No blog is needed", quoting "we don't need a blog" | Confirmed exclusion |

**Demo.** Click a confirmed line and its words light up in the client's message. Then show the test in which a planted "five-page" claim is stopped. If the live run blocked anything, open that panel too.

**Why judges should value it.** It turns the golden rule from a promise into a mechanism they can test live.

## Signature feature 2: Conflict Check

*Contradictions are shown, never quietly settled.*

| | |
|---|---|
| **Round 1 limitation** | Slide 8 says it "flags vague terms & conflicts", but no step in the workflow finds conflicts |
| **What changes** | Claims about the same subject are compared. **Contradictions** are separated from **changes of mind**. |
| **Expected benefit** | Long threads become safe to use, because the last message no longer hides an earlier one |
| **Complexity** | Medium |

**How it works**

1. Code pairs claims about the same concept that have different values, or a "yes" against a "no".
2. Code adds pairs that the decision graph marks as incompatible.
3. A model call reviews those pairs with the full request, and may suggest others.
4. Each pair is judged *conflict*, *change of mind* or *compatible*.
5. A change of mind needs **both** the model's verdict **and** a cue such as "actually" or "instead" in the later line. Otherwise it stays a conflict.

| Result | What the user sees |
|---|---|
| Conflict | One Unclear item with both quotes, and a question near the top |
| Change of mind | The later version Confirmed, with "Replaces: 5 pages" beneath |
| Possible contradiction, such as "simple but feature-rich" | An extra Unclear item. The original lines keep their status. |
| Schedule risk, such as launch in 10 days with content in 15 | An extra Unclear item. Both dates stay Confirmed. |

**Success criteria**

| Measure | Target |
|---|---|
| Real conflicts found | At least 80% of 12 pairs |
| Compatible pairs wrongly flagged | At most 20% of 12 near-miss pairs |
| Conflicts silently settled in the critical cases | None |

**Test cases**

| Text | Expected |
|---|---|
| "pay by card on the site" … "no online payments for now" | Conflict |
| "have 5 pages" … "Actually 3 pages is enough" | Change of mind: 3 confirmed, 5 shown as replaced |
| "launch by 1 March" … "we have until April" | Conflict, because there is no change cue |
| "5 pages" … "3 product categories" | No conflict |
| "blue logo" … "green buttons" | No conflict |

**Demo.** Paste the [bakery message](TESTING_STRATEGY.md#the-demo-message). The payment contradiction is the first question, and "3 pages" shows what it replaced.

**Why judges should value it.** It needs reasoning across a whole message, and a plain summary often hides exactly this.

## Signature feature 3: Explained Question Ranking

*The five questions that matter, and why.*

| | |
|---|---|
| **Round 1 limitation** | Questions are called "prioritised", but no method is given. The graph lists related topics without ordering them. |
| **What changes** | A visible scoring rule over the decision graph ranks each question by its importance and by how many other decisions wait on it |
| **Expected benefit** | A short list the user can send with confidence |
| **Complexity** | Medium |

**How it works**

1. The graph activates decisions for the project type, then adds more for each confirmed concept.
2. Decisions already settled by the client are removed.
3. Each open one is scored: `3 × importance + 2 × (decisions waiting on it, up to 4) + bonus`. The bonus is 4 for a conflict and 2 for an unclear item.
4. At most two questions per category enter the top five.
5. Each question shows its reason and its path through the graph.

**Worked example.** These scores were calculated from the planned graph for "Build a modern website quickly."

| Rank | Decision | Importance | Waiting on it | Bonus | Score |
|---:|---|---:|---:|---:|---:|
| 1 | Purpose | 5 | 7, capped at 4 | 0 | 23 |
| 2 | Pages | 5 | 4 | 0 | 23 |
| 3 | Features | 5 | 2 | 0 | 19 |
| 4 | Deadline ("quickly") | 5 | 0 | 2 | 17 |
| 5 | Who supplies text and images | 4 | 1 | 0 | 14 |

The problem statement names four gaps in that same sentence: pages, what the site must do, who provides content, and what "quickly" means. **All four are in the top five.**

**Success criteria**

| Measure | Target |
|---|---|
| Must-ask questions, labelled in advance, that reach the top five | At least 70% |
| Relevant missing decisions found | At least 85% |
| Questions with a stated reason | 100% |
| Same items in, same order out | 100% |

**Test cases**

| Situation | Expected |
|---|---|
| "Build a modern website quickly." | The table above |
| Online shop | Payment methods and product catalogue in the top five |
| Clinic site with online booking | Booking rules in the top five, and no shop questions |
| Purpose already stated | Purpose is not asked |
| A conflict exists | Its question gets the conflict bonus |

**Demo.** Run the clinic and shop samples one after the other. The questions change, and each explains itself: "Asked because the client wants online booking."

**Why judges should value it.** It gives the Round 1 graph a measurable job, and its ranking can be checked by hand.

## How the three work together

Evidence Lock makes individual lines trustworthy. Conflict Check makes the lines trustworthy together. Question Ranking turns whatever is left into action.

## What was considered and not chosen

| Candidate | Why it is not one of the three |
|---|---|
| Vague-word detection | Already in the problem statement, so it is part of the base product |
| Client answer link | Strong, but it changes the product's scope. It leads Round 3. |
| Completeness percentage | Suggests precision that does not exist |
| Acceptance criteria generation | Creates content the client never said |
| RAG or Neo4j | Technology, not an improvement a user can notice |
| Visual polish | Expected anyway, and not a technical improvement |

## Honest limits to state out loud

- The checks reduce false confirmations. They cannot remove them.
- The decision graph reflects its author's experience.
- The product shows what to ask. It cannot know the answers.
