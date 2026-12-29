# Problem Analysis

## The fundamental problem

The visible problem is that client requests are vague. The deeper one is that **nobody can see which parts are vague**.

When a freelancer reads "Build a modern website quickly", they fill the gaps from experience without noticing. They picture five pages, a contact form and two weeks. The client pictures something else. Both leave the conversation believing they agreed.

The gap stays invisible until something is built, which is when it is most expensive to fix.

So BriefReady's job is not to write a nicer document. It is to **make the boundary between "said" and "assumed" visible before work starts**.

This is why a polished AI summary can make things worse. It turns guesses into confident prose and hides that boundary.

## Evidence that the problem is real

### Research

| Finding | Source | Limits |
|---|---|---|
| Survey data from 228 companies in 10 countries was used to study which requirements problems practitioners meet, with their causes and effects | [Méndez Fernández et al., NaPiRE](https://arxiv.org/abs/1611.10288) | Companies, not freelancers |
| Ten practitioners rated ambiguity among the most severe *and* most frequent requirement defects | [Gentili and Falessi, 2024](https://arxiv.org/abs/2404.11106) | One safety-critical company |
| Language models struggle to tell well-specified from underspecified instructions. Interaction improved results by up to 74% over not asking. | [Ambig-SWE, 2025](https://arxiv.org/abs/2502.13069) | Coding tasks |
| Models often build different things from the same ambiguous requirement and cannot reliably notice the ambiguity themselves | [Orchid, 2026](https://arxiv.org/abs/2604.21505) | Function-level coding tasks |
| Agents either start too early or use up their question budget asking about everything | [SpecBench, 2026](https://arxiv.org/abs/2606.20585) | Agent benchmark |

These were read as abstracts, not full papers. Read the full text of any paper before quoting it to judges.

### What freelancers say

These are public posts on Freelancing Stack Exchange, used under CC BY-SA. They are individual accounts, not statistics.

| Post | What happened | What it shows |
|---|---|---|
| [How to deal with "Scope Creep"?](https://freelancing.stackexchange.com/questions/113) (jayantS, 2013) | A forum was "discussed and approved", then the client asked for star ratings on every comment, on a fixed price | Agreement on a feature's name is not agreement on its contents |
| [Multiple unexpected "redos"](https://freelancing.stackexchange.com/questions/3226) (Miro, 2015) | "The original 6 weeks of work are now discarded" after requirements kept changing | Changes need to be visible and traceable |
| [Constant changes to work](https://freelancing.stackexchange.com/questions/3367) (Ghoul Fool, 2015) | Endless design rounds, which the author calls "aesthetics creep" | Subjective style with no agreed finish line |
| [Scope creep before work has started](https://freelancing.stackexchange.com/questions/546) (user510, 2013) | Scope grew after the contract was drafted, despite a "hard deadline" | Deadline and scope pull against each other |

### What is still missing

There are **no interviews or user tests yet**. Talking to five freelancers is the most valuable thing that can be added. The protocol is in [Testing strategy](../planning/TESTING_STRATEGY.md#user-testing).

## The ten questions

### 1. Why do people struggle with vague requests?

- **Clients do not know what they do not know.** They describe the outcome they want, not the decisions behind it.
- **Builders fill gaps automatically**, and experts do it fastest.
- **Asking feels risky.** Many questions can look inexperienced or slow the sale.
- **There is no business analyst.** In a small team, the person selling is also the person building.
- **Chat hides change.** An early "5 pages" and a later "just 3" sit in the same thread with nothing marking the difference.

### 2. What is commonly missing?

The problem statement names pages, features, content, deadline and definition of done. The planned decision graph adds others that usually matter, such as who approves the work, who pays for hosting, and what happens after launch.

The graph is curated from general web-project knowledge. **It has not yet been validated with practitioners.**

### 3. Why do ordinary AI summaries fail here?

| Failure | Why it happens |
|---|---|
| Invented detail | The model is trained to produce plausible, complete text, and a complete brief looks better than an honest one |
| Lost certainty | "Maybe a blog later" becomes "Blog section" |
| Silent conflict resolution | Given "5 pages" and "3 pages", it picks one |
| No view of absence | It describes what is present and rarely lists what is not |
| No proof | The reader must re-read the whole thread to check it |

### 4. Extraction, ambiguity detection and validation

| Task | Question it answers | Who does it |
|---|---|---|
| Extraction | What did the client mention? | Model |
| Ambiguity detection | Could two reasonable people read this differently? | Word list plus model |
| Validation | Is our statement of it faithful to the client's words? | Code first, then a separate model check |

Doing all three in one prompt asks the model to mark its own work.

### 5. What counts as Confirmed, Unclear or Missing?

**Confirmed** needs every one of these:

1. The quote exists in the request.
2. The quote supports the whole statement, not only part of it.
3. The client was firm, not tentative, conditional or asking.
4. The statement does not depend on a vague word.
5. Nothing else in the request contradicts it.

**Unclear** means the client raised it but at least one of conditions 2 to 5 fails. The reason is always shown.

**Missing** means the decision is relevant to this project and a search of the request finds no mention of it.

A firm "no" counts as Confirmed. "We don't need a blog" is a confirmed exclusion and is valuable scope.

### 6. Explicit statement or inferred possibility?

| Client text | Explicit | Only inferred, never Confirmed |
|---|---|---|
| "Customers should pay by card on the site" | Card payment on the site | Refund policy, payment provider, user accounts |
| "Something like Airbnb" | Airbnb is a reference | Search, reviews, maps |
| "My nephew will send the photos" | Nephew supplies photos | Nephew writes the text |

Inferences are useful, but only as **questions**. They enter through the decision graph as Missing decisions and never as claims.

### 7. How is evidence preserved?

The request is stored once and never edited. Evidence is a pair of positions into that text, so a displayed quote is always cut from the original rather than retyped by a model.

### 8. How are contradictions found?

Compare claims about the same subject for different values, or for a "yes" against a "no". A model then judges the candidates in context. Neither version is ever chosen silently. A clear change of mind, such as "Actually 3 pages", is treated differently from a contradiction.

### 9. How is hallucination avoided?

By structure rather than by asking politely:

- The model cannot set a status.
- The model cannot create Missing items.
- A claim without a located quote cannot become an item.
- The brief is assembled from items by code, with no model writing the final text.
- Questions come from reviewed templates filled with the client's own words.

A supported-but-wrong reading is still possible. That remaining risk is measured as the [False-Confirmed Rate](../planning/TESTING_STRATEGY.md#metrics).

### 10. What makes it useful in real work?

- It takes a paste, not a form.
- It gives a **short** list of questions that can be sent as they are.
- Each question explains itself, so the user can defend asking it.
- The user can correct anything, because they may know things the message does not say.
- The output pastes cleanly into email, chat or a document.

## By perspective

| Who | Moment of need | Main fear | What they need most |
|---|---|---|---|
| **Freelancer** | Before quoting | Underpricing, then working unpaid | Which open decisions could change the price |
| **Independent developer** | Before choosing an approach | Building the wrong thing well | Hidden decisions behind each feature |
| **Designer** | Before the first mockup | Endless rounds on "modern" | Subjective words turned into answerable questions |
| **Agency** | Before a proposal | Different staff reading one email differently | A shared, evidence-linked record |
| **Small business (as client)** | Before sending a request | Paying for the wrong thing | Seeing its own gaps |

**Primary user for Round 2: a freelancer who builds websites and is about to quote.** The other groups benefit, but design choices are settled in this person's favour. A narrower user makes the ranking of questions meaningful.

## Success, stated simply

After using BriefReady, a freelancer can answer three questions in under a minute:

1. What has my client definitely asked for, in their words?
2. What must I not assume?
3. What should I ask first?
