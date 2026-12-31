import { errorFromResponse, networkError } from './errors'
import type {
  AddClientReply,
  AddItem,
  ConfirmItem,
  CreateProject,
  CreateRagDocument,
  EstimateRequest,
  ExportFormat,
  ExportPart,
  ExportResult,
  FinalDocumentRequest,
  FinalDocumentView,
  MarketEstimateView,
  ProjectCreated,
  ProjectDetail,
  ProjectListItem,
  RagAnswerView,
  RagCitationView,
  RagDocumentView,
  RagOverviewView,
  RagQueryRequest,
  ResolveConflict,
  RunStatus,
  Sample,
  UpdateItem,
  UpdateProject,
  UpdateQuestion,
  UpdateWorkspaceProfile,
  WorkspaceProfileView,
} from './types'

type Transport = (url: string, init: RequestInit) => Promise<Response>

let transport: Transport = (url, init) => fetch(url, init)

export function setTransport(next: Transport): void {
  transport = next
}

const WAKE_AFTER_MS = 5000
let answered = false
let waking = false
let wakeTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function setWaking(next: boolean): void {
  if (waking === next) return
  waking = next
  listeners.forEach((listener) => listener())
}

export const serverWake = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  isWaking: () => waking,
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!answered && wakeTimer === undefined) {
    wakeTimer = setTimeout(() => setWaking(true), WAKE_AFTER_MS)
  }
  let response: Response
  try {
    response = await transport(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw networkError()
  }
  // A gateway error while the host starts is not the application answering.
  if (![502, 503, 504].includes(response.status)) {
    answered = true
    clearTimeout(wakeTimer)
    setWaking(false)
  }
  if (!response.ok) throw await errorFromResponse(response)
  if (response.status === 204) return undefined as T
  try {
    return (await response.json()) as T
  } catch {
    throw networkError()
  }
}

const id = encodeURIComponent

export const api = {
  health: () => request<{ status: 'ok' }>('GET', '/health'),
  listSamples: () => request<Sample[]>('GET', '/samples'),
  createProject: (body: CreateProject) => request<ProjectCreated>('POST', '/projects', body),
  listProjects: () => request<ProjectListItem[]>('GET', '/projects'),
  getProject: (projectId: string) => request<ProjectDetail>('GET', `/projects/${id(projectId)}`),
  updateProject: (projectId: string, body: UpdateProject) =>
    request<ProjectDetail>('PATCH', `/projects/${id(projectId)}`, body),
  deleteProject: (projectId: string) => request<void>('DELETE', `/projects/${id(projectId)}`),
  getRun: (projectId: string) => request<RunStatus>('GET', `/projects/${id(projectId)}/run`),
  addClientReply: (projectId: string, body: AddClientReply) =>
    request<ProjectDetail>('POST', `/projects/${id(projectId)}/reply`, body),
  retry: (projectId: string) => request<unknown>('POST', `/projects/${id(projectId)}/retry`),
  addItem: (projectId: string, body: AddItem) =>
    request<ProjectDetail>('POST', `/projects/${id(projectId)}/items`, body),
  updateItem: (itemId: string, body: UpdateItem) =>
    request<ProjectDetail>('PATCH', `/items/${id(itemId)}`, body),
  confirmItem: (itemId: string, body: ConfirmItem) =>
    request<ProjectDetail>('POST', `/items/${id(itemId)}/confirm`, body),
  reopenItem: (itemId: string, version: number) =>
    request<ProjectDetail>('POST', `/items/${id(itemId)}/reopen`, { version }),
  resolveConflict: (conflictId: string, body: ResolveConflict) =>
    request<ProjectDetail>('POST', `/conflicts/${id(conflictId)}/resolve`, body),
  updateQuestion: (questionId: string, body: UpdateQuestion) =>
    request<ProjectDetail>('PATCH', `/questions/${id(questionId)}`, body),
  export: (projectId: string, part: ExportPart, format: ExportFormat) =>
    request<ExportResult>('GET', `/projects/${id(projectId)}/export?part=${part}&format=${format}`),
  listRagDocuments: () => request<RagOverviewView>('GET', '/rag/documents'),
  createRagDocument: (body: CreateRagDocument) =>
    request<RagDocumentView>('POST', '/rag/documents', body),
  deleteRagDocument: (docId: string) => request<void>('DELETE', `/rag/documents/${id(docId)}`),
  askRag: (body: RagQueryRequest) => request<RagAnswerView>('POST', '/rag/ask', body),
  getProjectRagContext: (projectId: string) =>
    request<RagCitationView[]>('GET', `/projects/${id(projectId)}/rag-context`),
  estimateProject: (projectId: string, body: EstimateRequest = {}) =>
    request<MarketEstimateView>('POST', `/projects/${id(projectId)}/estimate`, body),
  generateFinalDocument: (projectId: string, body: FinalDocumentRequest = {}) =>
    request<FinalDocumentView>('POST', `/projects/${id(projectId)}/document`, body),
  getWorkspaceProfile: () => request<WorkspaceProfileView>('GET', '/workspace/profile'),
  updateWorkspaceProfile: (body: UpdateWorkspaceProfile) =>
    request<WorkspaceProfileView>('PATCH', '/workspace/profile', body),
  deleteWorkspace: () => request<void>('DELETE', '/workspace'),
}
