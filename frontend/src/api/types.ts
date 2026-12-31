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

export interface AddClientReply {
  reply_text: string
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

export type RagSourceType = 'upload' | 'note' | 'project'

export interface RagDocumentView {
  id: string
  title: string
  source_type: RagSourceType
  project_id: string | null
  chunk_count: number
  char_count: number
  preview: string
  created_at: string
  updated_at: string
}

export interface CreateRagDocument {
  title: string
  content: string
  source_type?: 'upload' | 'note'
}

export interface RagCitationView {
  chunk_id: string
  document_id: string
  document_title: string
  source_type: RagSourceType
  project_id: string | null
  chunk_index: number
  score: number
  excerpt: string
}

export type RagMode = 'ai' | 'fast'

export interface RagQueryRequest {
  query: string
  project_id?: string | null
  top_k?: number
  mode?: RagMode
}

export interface RagAnswerView {
  query: string
  answer: string
  suggested_client_reply: string | null
  confidence: 'high' | 'medium' | 'low'
  grounded: boolean
  used_llm: boolean
  cached: boolean
  model: string | null
  citations: RagCitationView[]
}

export interface RagCostStats {
  llm_calls_saved: number
  rag_cache_hits: number
  support_auto_verified: number
  conflict_calls_skipped: number
  delta_reply_runs: number
}

export interface RagOverviewView {
  documents: RagDocumentView[]
  total_documents: number
  total_chunks: number
  cost_stats?: RagCostStats
}

export type MarketRegion = 'india' | 'global' | 'us' | 'uk' | 'eu'
export type ExperienceTier = 'junior' | 'mid' | 'senior' | 'agency'

export interface WorkspaceProfileView {
  freelancer_name: string
  studio_name: string
  contact_email: string
  default_region: MarketRegion
  default_tier: ExperienceTier
  custom_hourly_rate: number | null
  payment_terms: string
  quote_validity_days: number
}

export interface UpdateWorkspaceProfile {
  freelancer_name?: string
  studio_name?: string
  contact_email?: string
  default_region?: MarketRegion
  default_tier?: ExperienceTier
  custom_hourly_rate?: number | null
  clear_hourly_rate?: boolean
  payment_terms?: string
  quote_validity_days?: number
}

export interface EstimateRequest {
  region?: MarketRegion | null
  tier?: ExperienceTier | null
  hourly_rate_override?: number | null
  include_rush?: boolean | null
}

export interface PriceLineItem {
  id: string
  label: string
  category: string
  source: 'base' | 'feature_driver' | 'confirmed' | 'rush'
  hours_min: number
  hours_max: number
  amount_min: number
  amount_max: number
  note: string
}

export interface BudgetComparison {
  client_budget_raw: string
  client_budget_amount: number
  currency: string
  currency_symbol: string
  status: 'healthy' | 'tight' | 'under_budget' | 'generous'
  verdict: string
  suggested_reply: string
}

export interface MarketEstimateView {
  project_id: string
  project_type_label: string
  region: MarketRegion
  region_label: string
  currency: string
  currency_symbol: string
  tier: ExperienceTier
  tier_label: string
  hourly_rate: number
  floor_price: number
  recommended_price: number
  ceiling_price: number
  total_hours_min: number
  total_hours_max: number
  estimated_weeks_min: number
  estimated_weeks_max: number
  confidence_score: number
  uncertainty_pct: number
  rush_detected: boolean
  rush_applied: boolean
  rush_reason: string | null
  line_items: PriceLineItem[]
  unpriced_risks: string[]
  budget_comparison: BudgetComparison | null
  rag_precedents: RagCitationView[]
}

export interface DocumentRequirementView {
  id: string
  text: string
  provenance_label: string | null
  quotes: string[]
  confirmation_note: string | null
  done: boolean
}

export interface DocumentSectionView {
  id: string
  title: string
  items: DocumentRequirementView[]
}

export interface DocumentOpenItemView {
  id: string
  kind: 'conflict' | 'unclear' | 'missing'
  statement: string
  reason: string
}

export interface FinalDocumentRequest {
  include_pricing?: boolean
  include_quotes?: boolean
  include_open_items?: boolean
  include_signoff?: boolean
  freelancer_name?: string | null
  studio_name?: string | null
  contact_email?: string | null
  client_name?: string | null
  payment_terms?: string | null
  quote_validity_days?: number | null
  custom_price_override?: number | null
  region?: MarketRegion | null
  tier?: ExperienceTier | null
  hourly_rate_override?: number | null
  include_rush?: boolean | null
}

export interface FinalDocumentView {
  project_id: string
  document_id: string
  generated_at: string
  title: string
  project_type_label: string
  readiness_pct: number
  confirmed_count: number
  open_count: number
  freelancer_name: string
  studio_name: string
  contact_email: string
  client_name: string
  payment_terms: string
  quote_validity_days: number
  include_pricing: boolean
  include_quotes: boolean
  include_open_items: boolean
  include_signoff: boolean
  quoted_price: number | null
  executive_summary: string
  sections: DocumentSectionView[]
  exclusions: DocumentRequirementView[]
  timeline_and_responsibilities: DocumentRequirementView[]
  acceptance_criteria: DocumentRequirementView[]
  open_items: DocumentOpenItemView[]
  questions: string[]
  estimate: MarketEstimateView | null
  markdown: string
  html: string
  filename_base: string
}
