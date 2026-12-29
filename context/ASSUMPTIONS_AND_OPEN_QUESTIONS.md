# Assumptions and Open Questions

BriefReady must not hide its assumptions, so neither should its plan.

## Questions for the organiser

| ID | Question | Why it matters | Until answered |
|---|---|---|---|
| Q1 | When is the build window? | | **Partly answered.** Opens 29 Dec 2026, 10:00 IST. The organiser wrote "Thursday, 1st Jan, 10:00 AM", but 1 January 2027 is a Friday. **Work to Thursday 31 December, 10:00 IST** until this is cleared up. |
| Q2 | When are the three improvements judged? | | **Answered:** named in Round 2, delivered in Round 3 |
| Q3 | Where are they named? | | **Answered:** in the submission form |
| Q4 | How long will judges use the link, and will they test it live? | Hosting and usage limits | Assume live use at any time |
| Q5 | Is there a required format for contributions and AI disclosure? | Compliance | Use the table in [Requirements](REQUIREMENTS_AND_CONSTRAINTS.md#ai-disclosure-record) |
| Q6 | May the problem statement be republished in a public repository? | Intellectual property | Check before pushing |

## Questions for Yash

| ID | Question | Default if unanswered |
|---|---|---|
| Y1 | Leave out Neo4j and embeddings? | **Answered 29 Dec: yes, leave both out** |
| Y2 | What can be spent on model use and hosting? | Prepaid model credit with a hard cap, and one small paid server during judging |
| Y3 | Can you reach five freelancers, developers or designers for short tests? | Assume yes. **Start asking now**, because this is the slowest step. |
| Y4 | Can someone else label some evaluation cases? | One labeller, stated as a limitation |
| Y5 | Which AI tools helped make the Round 1 deck? | Left open in the disclosure table |

## Assumptions

| ID | Assumption | If wrong | Checked by |
|---|---|---|---|
| A1 | Requests are in English | Word lists and prompts need extending | User tests |
| A2 | Most requests fit in 12,000 characters | Longer threads need splitting | User tests |
| A3 | Web and app projects are the main use | More project types needed | User tests |
| A4 | Users prefer a few strong questions to a full list | Show more by default | User tests |
| A5 | Qwen3.5-27B can extract claims well enough | Switch model through configuration | T-08 |
| A6 | A zero-retention host with structured output stays available for the chosen model | Change host or model. Do not quietly relax privacy. | T-08 |
| A7 | The decision graph reflects what freelancers need | Questions feel generic or wrong | Yash's review in T-11, user tests |
| A8 | An analysis can finish within about 30 seconds | Improve progress display, or use a faster model | T-08 |
| A9 | Judges accept a login-free app | Add a shared access code | Q4 |

## Known weaknesses of this plan

1. **The same model family checks its own claims.** The second check uses a separate prompt with less context, but shared blind spots remain. Rules catch only numbers, dates, money and names.
2. **The graph is one author's view.** It was drafted with AI help from general knowledge and has no practitioner review yet.
3. **Ranking weights are set by hand.** They are transparent and testable, but not learned from data.
4. **The evaluation set is small.** Thirty cases can show large differences, not small ones. Always report counts next to percentages.
5. **The author of the tests is also the author of the system.** Hold back the test cases and do not tune against them.
6. **Research was limited.** Web search was unavailable during planning, so sources were fetched directly from known addresses. Papers were read as abstracts, and competing products were **not** surveyed. Make no claims about competitors.
7. **Hosted models are not perfectly repeatable**, even at temperature zero. Consistency is measured, not assumed.
