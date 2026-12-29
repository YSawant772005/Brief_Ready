// Mirrors backend/app/schemas/api.py and enums.py. Change both together.

export type Category =
  | 'goal'
  | 'deliverable'
  | 'feature'
  | 'quality'
  | 'design'
  | 'content'
  | 'timeline'
  | 'budget'
  | 'constraint'
  | 'responsibility'
  | 'audience'
  | 'acceptance'

export type Provenance = 'client_request' | 'decision_graph' | 'user_confirmed' | 'user_added'

export type UnclearReason =
  | 'vague_term'
  | 'tentative'
  | 'conditional'
  | 'open_question'
  | 'conflicting'
  | 'partial_support'
  | 'not_verified'
  | 'mentioned_not_resolved'
  | 'tension'
  | 'schedule_risk'

export type BlockedReason = 'quote_not_found' | 'unsupported'

export type SpanRole = 'support' | 'conflict_a' | 'conflict_b' | 'replaced' | 'mention'

export type ConflictKind = 'value' | 'yes_no' | 'incompatible' | 'tension' | 'schedule'

export type ConflictNature = 'contradiction' | 'possible_contradiction' | 'schedule_risk'

export type RunState =
  | 'queued'
  | 'extracting'
  | 'verifying'
  | 'discovering'
  | 'done'
  | 'done_limited'
  | 'failed'

export type ProjectType =
  | 'project'
  | 'website'
  | 'ecommerce'
  | 'web_app'
  | 'mobile_app'
  | 'design_only'

export type ProjectTypeSource = 'detected' | 'keyword' | 'user'

export type Bucket = 'ask_first' | 'ask_later'

export interface ScoreParts {
  importance: number
  waiting: number
  bonus: number
}

export interface CreateProject {
  request_text: string
  title?: string | null
  received_on?: string | null
}

export interface RunError {
  code: string
  message: string
}

export interface RunStatus {
  state: RunState
  stage_label: string
  notices: string[]
  limited_reason: string | null
  error: RunError | null
  can_retry: boolean
}

export interface ProjectCreated {
  project_id: string
  run: RunStatus
}

export interface ProjectTypeInfo {
  id: ProjectType
  label: string
  source: ProjectTypeSource
}

export interface Summary {
  confirmed: number
  unclear: number
  missing: number
  key_decisions_open: number
  blocked: number
}

export interface Evidence {
  start: number
  end: number
  quote: string
  role: SpanRole
}

export interface ItemBase {
  id: string
  category: Category
  statement: string
  user_text: string | null
  dismissed: boolean
  version: number
}

export interface ConfirmedItem extends ItemBase {
  provenance: Provenance
  evidence: Evidence[]
  replaces_text: string | null
  date_hint: string | null
  confirmation_note: string | null
  is_exclusion: boolean
  can_reopen: boolean
  done: boolean
}

export interface UnclearItem extends ItemBase {
  evidence: Evidence[]
  reason_code: UnclearReason
  reason_text: string
  date_hint: string | null
  conflict_id: string | null
}

export interface MissingItem extends ItemBase {
  importance: number
  why: string
  graph_path: string[]
}

export interface ConflictSideView {
  statement: string
  evidence: Evidence[]
}

export interface ConflictView {
  id: string
  item_id: string
  kind: ConflictKind
  nature: ConflictNature
  explanation: string
  side_a: ConflictSideView
  side_b: ConflictSideView
}

export interface QuestionView {
  id: string
  item_id: string
  rank: number
  bucket: Bucket
  text: string
  user_text: string | null
  reason: string
  graph_path: string[]
  score: number
  score_parts: ScoreParts
  included: boolean
}

export interface BlockedClaimView {
  statement: string
  claimed_quote: string
  reason_code: BlockedReason
  reason_text: string
}

export interface ProjectDetail {
  id: string
  title: string
  request_text: string
  received_on: string | null
  notes: string
  created_at: string
  expires_at: string
  project_type: ProjectTypeInfo
  run: RunStatus
  summary: Summary
  confirmed: ConfirmedItem[]
  unclear: UnclearItem[]
  missing: MissingItem[]
  conflicts: ConflictView[]
  questions: QuestionView[]
  blocked_claims: BlockedClaimView[]
}

export interface ProjectListItem {
  id: string
  title: string
  created_at: string
  expires_at: string
  state: RunState
  summary: Summary
}

export interface UpdateProject {
  title?: string
  notes?: string
  project_type?: ProjectType
}

export interface AddItem {
  category: Category
  text: string
  note?: string | null
}

export interface UpdateItem {
  version: number
  user_text?: string | null
  dismissed?: boolean
  done?: boolean
}

export interface ConfirmItem {
  version: number
  answer: string
  note?: string | null
}

export interface ResolveConflict {
  choice: 'kept_a' | 'kept_b' | 'other'
  answer?: string | null
  note?: string | null
}

export interface UpdateQuestion {
  user_text?: string | null
  included?: boolean
}

export interface ExportResult {
  content: string
  filename: string
}

export type ExportPart = 'brief' | 'questions' | 'checklist' | 'all'
export type ExportFormat = 'markdown' | 'text'

export interface Sample {
  id: string
  label: string
  text: string
}
