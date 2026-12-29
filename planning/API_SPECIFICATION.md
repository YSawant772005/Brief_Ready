# API Specification

Base path `/api/v1`. JSON only. FastAPI generates the OpenAPI schema, and the frontend types are generated from that.

## Rules for every endpoint

- **Workspace.** A signed cookie identifies the user's workspace. The first request creates it.
- **Ownership.** Anything outside the workspace returns 404, never 403, so ids cannot be probed.
- **Editing.** Changes to items include `version`. A stale version returns 409 with the current item.
- **Tracing.** Every response carries `X-Request-ID`.
- **Unknown fields** are rejected.
- **Positions** count Unicode code points.
- **Changes return the whole project** (`ProjectDetail`), because one edit can alter counts, missing decisions and ranking.
- **Exact shapes** are in `backend/app/schemas/api.py`. That file wins over the examples below.

## Endpoints

| Method | Path | Purpose | Success |
|---|---|---|---|
| POST | `/projects` | Submit a request and start analysis | 202 |
| GET | `/projects` | List saved projects | 200 |
| GET | `/projects/{id}` | Everything the review needs | 200 |
| PATCH | `/projects/{id}` | Change title, notes or project type | 200 |
| DELETE | `/projects/{id}` | Delete permanently | 204 |
| GET | `/projects/{id}/run` | Progress | 200 |
| POST | `/projects/{id}/retry` | Run again after `failed` or `done_limited` | 202 |
| POST | `/projects/{id}/items` | Add an item | 201 |
| PATCH | `/items/{id}` | Edit text, dismiss, or tick | 200 |
| POST | `/items/{id}/confirm` | Mark as confirmed by the user | 200 |
| POST | `/items/{id}/reopen` | Undo that confirmation | 200 |
| POST | `/conflicts/{id}/resolve` | Choose a side, or write the answer | 200 |
| PATCH | `/questions/{id}` | Edit, include or exclude | 200 |
| GET | `/projects/{id}/export` | Brief, questions or checklist as text | 200 |
| DELETE | `/workspace` | Delete everything and clear the cookie | 204 |
| GET | `/samples` | The three built-in samples | 200 |
| GET | `/health` | Process is running | 200 |
| GET | `/ready` | Database reachable and graph loaded | 200 or 503 |

## Submit a request

`POST /projects`

```json
{
  "request_text": "Build a modern website quickly.",
  "title": null,
  "received_on": "2026-12-29"
}
```

| Field | Rule |
|---|---|
| `request_text` | 10 to 6,000 characters after ignoring outer spaces, with at least one letter |
| `title` | Optional, up to 120 |
| `received_on` | Optional, and not in the future |

```json
{
  "project_id": "0b8f…",
  "run": { "state": "queued", "stage_label": "Starting" }
}
```

## Check progress

`GET /projects/{id}/run`

```json
{
  "state": "verifying",
  "stage_label": "Checking every quote",
  "notices": [],
  "error": null,
  "can_retry": false
}
```

Poll about every 1.5 seconds, and slow to 3 seconds after 20. Stop at `done`, `done_limited` or `failed`.

## Get the review

`GET /projects/{id}`

The three statuses are **separate lists**, not one list with a label. A display mistake is then less likely to mix them.

```json
{
  "id": "0b8f…",
  "title": "Build a modern website",
  "request_text": "Build a modern website quickly.",
  "project_type": { "id": "website", "label": "Website", "source": "detected" },
  "run": { "state": "done", "notices": [] },
  "summary": {
    "confirmed": 1, "unclear": 2, "missing": 15,
    "key_decisions_open": 4, "blocked": 0
  },
  "confirmed": [
    {
      "id": "a1…",
      "category": "deliverable",
      "statement": "A website is to be built.",
      "user_text": null,
      "provenance": "client_request",
      "evidence": [
        { "start": 0, "end": 7, "quote": "Build a", "role": "support" },
        { "start": 15, "end": 22, "quote": "website", "role": "support" }
      ],
      "replaces_text": null,
      "done": false, "dismissed": false, "version": 1
    }
  ],
  "unclear": [
    {
      "id": "a2…",
      "category": "design",
      "statement": "The website should look modern.",
      "reason_code": "vague_term",
      "reason_text": "\"modern\" can mean different things to different people.",
      "evidence": [
        { "start": 8, "end": 14, "quote": "modern", "role": "support" }
      ],
      "date_hint": null, "conflict_id": null,
      "dismissed": false, "version": 1
    }
  ],
  "missing": [
    {
      "id": "a4…",
      "category": "deliverable",
      "statement": "Pages",
      "importance": 5,
      "why": "The page list drives the content needed and the price.",
      "graph_path": ["Website", "Pages"],
      "dismissed": false, "version": 1
    }
  ],
  "conflicts": [],
  "questions": [
    {
      "id": "q2…", "item_id": "a4…", "rank": 2, "bucket": "ask_first",
      "text": "How many pages do you need, and which ones?",
      "reason": "4 other decisions depend on this.",
      "score": 23,
      "score_parts": { "importance": 5, "waiting": 4, "bonus": 0 },
      "included": true
    }
  ],
  "blocked_claims": []
}
```

Lists are shortened here for readability. `quote` is always cut from `request_text` by the server at the moment of the response.

**About the counts.** The graph gives this request 17 active decisions. Two are Unclear (style and deadline), which leaves 15 Missing. Four with importance 5 are open: purpose, pages, features and deadline.

## Change the review

### Edit an item

`PATCH /items/{id}`

```json
{ "version": 1, "user_text": "A new website for the bakery." }
```

May include `user_text` (up to 500, or `null` to restore the original), `dismissed` and `done`. **`status` is not accepted here.** Editing wording never changes what the client confirmed.

### Mark as confirmed

`POST /items/{id}/confirm`

```json
{ "version": 1, "answer": "Launch by 1 March 2027", "note": "Client said so by phone, 3 Jan" }
```

Both text fields are required. The item becomes `confirmed` with provenance `user_confirmed`, and is always shown as "Confirmed by you", so it cannot be mistaken for something in the request. Discovery and ranking run again, without a model call.

### Settle a conflict

`POST /conflicts/{id}/resolve`

```json
{ "choice": "other", "answer": "Card online, or cash on collection", "note": "Client email, 4 Jan" }
```

`choice` is `kept_a`, `kept_b` or `other`. `answer` is required for `other`, and `note` is always required. The result is also `user_confirmed`.

### Change the project type

`PATCH /projects/{id}`

```json
{ "project_type": "ecommerce" }
```

Discovery and ranking run again without a model call. Items the user edited, confirmed or dismissed are kept. Untouched Missing items may change.

### Add an item

`POST /projects/{id}/items`

```json
{ "category": "constraint", "text": "Must use the client's existing domain", "note": "Agreed on a call" }
```

Saved as `confirmed` with provenance `user_added`, and labelled "Added by you".

## Export

`GET /projects/{id}/export?part=brief&format=markdown`

| Parameter | Values |
|---|---|
| `part` | `brief`, `questions`, `checklist`, `all` |
| `format` | `markdown`, `text` |

Returns `{ "content": "…", "filename": "…" }`.

### Brief rules

1. Sections follow the category order and are left out only when they have nothing to show.
2. Confirmed lines appear as statements.
3. Unclear lines, and Missing decisions with importance 3 or more, appear as `To be confirmed: …`.
4. Missing decisions with importance 2 or less appear only on the Questions screen.
5. Dismissed items never appear.
6. User-confirmed and user-added lines carry their label.
7. Statements keep the client's own terms, and each confirmed line can include its quote.
8. Project type and date interpretations are never included.

Example for "Build a modern website quickly.", shortened:

```markdown
# Project brief: Build a modern website

## Deliverables
- A website is to be built. (Client: "Build a … website")
- To be confirmed: Pages

## Design
- To be confirmed: The website should look modern. (Client: "modern")

## Timeline
- To be confirmed: The work should be done quickly. (Client: "quickly")
```

### Checklist rules

Only confirmed, non-dismissed items in `deliverable`, `feature` and `design` become checklist lines. Confirmed exclusions are listed under "Not included". Open points are listed below as "Waiting for the client", without a tick box.

### Questions

Plain text, numbered, with a short greeting and closing the user can edit. Only included questions appear.

## Errors

```json
{
  "error": {
    "code": "REQUEST_TOO_SHORT",
    "message": "Paste at least a sentence from your client.",
    "field": "request_text",
    "request_id": "b71c…"
  }
}
```

| Status | Code | When |
|---:|---|---|
| 400 | `ORIGIN_NOT_ALLOWED` | A change request from another site |
| 404 | `NOT_FOUND` | Unknown, expired or not yours |
| 409 | `VERSION_CONFLICT` | Changed elsewhere. Includes the current item. |
| 409 | `RUN_ACTIVE` | Analysis is still running |
| 409 | `RETRY_NOT_ALLOWED` | The last run succeeded |
| 413 | `BODY_TOO_LARGE` | Body over 64 KB |
| 422 | `REQUEST_TOO_SHORT`, `REQUEST_TOO_LONG`, `VALIDATION_ERROR` | Invalid input |
| 429 | `HOURLY_LIMIT`, `DAILY_LIMIT` | With `Retry-After` |
| 503 | `DATABASE_UNAVAILABLE` | Database cannot be reached |
| 500 | `INTERNAL_ERROR` | Anything unexpected, without technical detail |

**Model failures are not HTTP errors.** The run ends as `done_limited` or `failed`, and the project stays available.

## Limits

| Limit | Value |
|---|---|
| Analyses per workspace | 10 an hour |
| Analyses per address | 20 an hour |
| Analyses in total | 60 a day |
| Edits per workspace | 120 a minute |

These protect the free daily allowance. Saved sample results do not count.

Judges may share one office address. Raise the address limit before judging.
