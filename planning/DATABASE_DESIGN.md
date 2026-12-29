# Database Design

PostgreSQL holds user data. The decision graph is a versioned file in the repository, not a set of tables.

## Relationships

```mermaid
erDiagram
    WORKSPACES ||--o{ PROJECTS : owns
    PROJECTS ||--o{ ANALYSIS_RUNS : has
    PROJECTS ||--o{ ITEMS : contains
    PROJECTS ||--o{ CONFLICTS : contains
    PROJECTS ||--o{ QUESTIONS : contains
    ANALYSIS_RUNS ||--o{ ITEMS : produced
    ANALYSIS_RUNS ||--o{ BLOCKED_CLAIMS : rejected
    ITEMS ||--o{ EVIDENCE_SPANS : "proved by"
    ITEMS |o--o{ CONFLICTS : "explained by"
    ITEMS |o--o{ QUESTIONS : "asked by"
```

## Tables

Unless noted, every table has `id uuid` as its primary key and `created_at timestamptz`. Deleting a parent deletes its children.

### `workspaces`

| Column | Type | Notes |
|---|---|---|
| `token_hash` | text, unique | Hash of the cookie token. The token itself is never stored. |
| `last_seen_at` | timestamptz | |

### `projects`

| Column | Type | Notes |
|---|---|---|
| `workspace_id` | uuid, indexed | |
| `title` | text, 1 to 120 | Defaults to the first words of the request |
| `request_text` | text, 10 to 6,000 | **Never updated after creation** |
| `received_on` | date, null | Given by the user, and used only to interpret relative dates |
| `project_type` | text | From the graph |
| `project_type_source` | text | `detected`, `keyword` or `user` |
| `notes` | text, up to 5,000 | The user's own notes |
| `expires_at` | timestamptz, indexed | Creation plus 30 days |
| `updated_at` | timestamptz | |

Before storing, convert `\r\n` to `\n` and remove null characters. Change nothing else, because every evidence position refers to this exact text.

### `analysis_runs`

| Column | Type | Notes |
|---|---|---|
| `project_id` | uuid, indexed | |
| `state` | text | See [states](#enumerations) |
| `limited_reason` | text, null | Why limited mode was used |
| `notices` | jsonb | For example, `conflict_check_unavailable` |
| `error_code` | text, null | |
| `model`, `host` | text, null | What actually answered |
| `prompt_versions` | jsonb | |
| `graph_version` | text | |
| `metrics` | jsonb | Tokens and time per stage. Never text. |
| `ip_hash` | text, null | Rate limiting only. Cleared after 24 hours. |
| `heartbeat_at`, `finished_at` | timestamptz, null | |

At most one active run per project, enforced by a partial unique index.

### `items`

The central table. Confirmed, Unclear and Missing points all live here with a strict `status`.

| Column | Type | Notes |
|---|---|---|
| `project_id` | uuid, indexed | |
| `run_id` | uuid, null | Null for items the user added |
| `status` | text | `confirmed`, `unclear` or `missing` |
| `category` | text | |
| `provenance` | text | `client_request`, `decision_graph`, `user_confirmed` or `user_added` |
| `statement` | text | What the system wrote. Never changed by the user. |
| `user_text` | text, null | The user's version, shown when present |
| `modality` | text, null | |
| `reason_code` | text, null | Required for Unclear |
| `reason_text` | text, null | Plain explanation |
| `concept_id` | text, null | Id in the graph |
| `value_type`, `value_text` | text, null | |
| `date_hint` | text, null | "Read as Fri 8 Jan 2027". Never exported as fact. |
| `replaces_text` | text, null | Earlier wording, after a change of mind |
| `graph_path` | jsonb, null | Labels along the path |
| `importance` | smallint, null | 1 to 5 |
| `confirmation_note` | text, null | How the user knows, such as "by phone, 3 Jan" |
| `original_status` | text | Lets a user undo a confirmation |
| `dismissed` | boolean | Default false |
| `done` | boolean | Checklist tick, default false |
| `position` | integer | Display order |
| `version` | integer | Prevents one edit silently overwriting another |

**Database checks**

| Rule | Purpose |
|---|---|
| `status = 'unclear'` needs a `reason_code` | No unexplained doubt |
| `status = 'missing'` needs `provenance = 'decision_graph'` | The model can never create a Missing item |
| `provenance = 'user_confirmed'` needs `status = 'confirmed'` and a `confirmation_note` | User confirmations stay traceable |
| `provenance = 'client_request'` and `status = 'confirmed'` needs at least one evidence span | **The golden rule.** Checked when saving, inside the same transaction, because it spans two tables. |

### `evidence_spans`

| Column | Type | Notes |
|---|---|---|
| `item_id` | uuid, indexed | |
| `start_pos`, `end_pos` | integer | Code points. Start included, end excluded. |
| `match_kind` | text | `exact`, `tolerant` or `near` |
| `role` | text | `support`, `conflict_a`, `conflict_b`, `replaced` or `mention` |

The quote text is not stored. It is cut from `request_text` when needed, so it cannot differ.

### `conflicts`

| Column | Type | Notes |
|---|---|---|
| `project_id`, `item_id` | uuid | The Unclear item that represents the conflict |
| `kind` | text | `value`, `yes_no` or `incompatible` |
| `explanation` | text | |
| `found_by` | text | `code`, `model` or `both` |
| `state` | text | `open` or `resolved` |
| `resolution` | text, null | `kept_a`, `kept_b` or `other` |
| `side_a`, `side_b` | jsonb | Statement and span for each side |

### `questions`

| Column | Type | Notes |
|---|---|---|
| `project_id`, `item_id` | uuid | |
| `text` | text | Generated |
| `user_text` | text, null | Edited by the user |
| `reason` | text | Shown under the question |
| `score` | integer | |
| `score_parts` | jsonb | Importance, waiting count and bonus |
| `rank` | integer | |
| `bucket` | text | `ask_first` or `ask_later` |
| `included` | boolean | Part of the copied list. True for `ask_first`. |

### `blocked_claims`

| Column | Type | Notes |
|---|---|---|
| `run_id` | uuid, indexed | |
| `statement`, `claimed_quote` | text | |
| `reason_code` | text | `quote_not_found` or `unsupported` |
| `reason_text` | text | |

## Enumerations

| Name | Values |
|---|---|
| `ItemStatus` | confirmed, unclear, missing |
| `Category` | goal, deliverable, feature, quality, design, content, timeline, budget, constraint, responsibility, audience, acceptance |
| `Modality` | firm, tentative, conditional, negated, question, background |
| `Provenance` | client_request, decision_graph, user_confirmed, user_added |
| `UnclearReason` | vague_term, tentative, conditional, open_question, conflicting, partial_support, not_verified, mentioned_not_resolved, tension, schedule_risk |
| `ConflictNature` | contradiction, possible_contradiction, schedule_risk |
| `BlockedReason` | quote_not_found, unsupported |
| `RunState` | queued, extracting, verifying, discovering, done, done_limited, failed |
| `ProjectType` | project, website, ecommerce, web_app, mobile_app, design_only |

Store these as text with a check constraint. They are easier to change than native PostgreSQL enumerations.

## Core Pydantic models

These are contracts, not implementation. Write them in T-02 before any dependent work.

```python
class RawClaim(StrictModel):          # from the model, untrusted
    category: Category
    statement: str
    quotes: list[str]
    modality: Modality
    concept_id: ConceptId | None
    value_type: ValueType | None
    value_text: str | None

class Span(StrictModel):              # positions in request_text
    start: int
    end: int
    match_kind: MatchKind

class LocatedClaim(StrictModel):      # passed check 1
    claim_id: str
    raw: RawClaim
    spans: list[Span]                 # at least one

class SupportVerdict(StrictModel):    # result of check 2
    claim_id: str
    support: Literal["supported", "partial", "unsupported", "not_checked"]
    reason: str

class ItemDraft(StrictModel):         # output of the status rules
    status: ItemStatus
    provenance: Provenance
    statement: str
    spans: list[Span]
    reason_code: UnclearReason | None
```

`StrictModel` rejects unknown fields. `RawClaim` has **no status field**, so the type system itself stops the model from deciding.

## The decision graph file

```yaml
version: "2027.1"
decisions:
  - id: payment_methods
    label: Payment methods
    category: feature
    importance: 5
    question: How should customers pay?
    why: The payment method affects cost, setup time and what the client must arrange.
    keywords: [pay, payment, card, upi, cash on delivery]
    unlocks: [refunds, tax_invoicing]
```

**At startup, refuse to run if** an id is duplicated, a link points nowhere, `UNLOCKS` contains a loop, a decision cannot be reached, or importance is outside 1 to 5.

## Storage and retention

- A project should need only tens of kilobytes. Neon's free plan listed 1 GB per project when checked, which is ample.
- Every read ignores projects past `expires_at`, so expired data disappears on time even if cleanup is late.
- Cleanup runs at startup and at most once a day after that.
- Deleting is permanent. Neon's free plan keeps up to six hours of restore history, so say "removed from the app immediately" and avoid claiming instant erasure from backups.

## If Neo4j is added later

The file maps directly: each decision, concept and type becomes a node, and each link becomes a relationship of the same name. User data stays in PostgreSQL.
