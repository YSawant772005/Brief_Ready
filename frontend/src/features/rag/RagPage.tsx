import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Copy,
  Database,
  FileText,
  FolderKanban,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import type { CreateRagDocument, RagAnswerView, RagMode } from '../../api/types'
import { BuddyTip } from '../../components/BuddyTip'
import { useAnnounce, useCopy } from '../../components/toastContext'
import { formatDate } from '../../lib/labels'

const SAMPLE_PROMPTS = [
  'What are our standard payment and deposit terms?',
  'What timelines or delivery rules do we mention?',
  'What did past clients confirm in earlier projects?',
]

export function RagPage() {
  const [question, setQuestion] = useState('')
  const [mode, setMode] = useState<RagMode>('ai')
  const [history, setHistory] = useState<RagAnswerView[]>([])

  const [docTitle, setDocTitle] = useState('')
  const [docContent, setDocContent] = useState('')
  const [docSource, setDocSource] = useState<'note' | 'upload'>('note')
  const fileRef = useRef<HTMLInputElement>(null)

  const queryClient = useQueryClient()
  const announce = useAnnounce()
  const copy = useCopy()

  const docsQuery = useQuery({
    queryKey: ['rag-documents'],
    queryFn: () => api.listRagDocuments(),
  })

  const askMutation = useMutation({
    mutationFn: (q: string) => api.askRag({ query: q, top_k: 5, mode }),
    onSuccess: (answer) => {
      setHistory((prev) => [answer, ...prev])
      setQuestion('')
      void queryClient.invalidateQueries({ queryKey: ['rag-documents'] })
    },
  })

  const addDocMutation = useMutation({
    mutationFn: (body: CreateRagDocument) => api.createRagDocument(body),
    onSuccess: (doc) => {
      setDocTitle('')
      setDocContent('')
      setDocSource('note')
      if (fileRef.current) fileRef.current.value = ''
      void queryClient.invalidateQueries({ queryKey: ['rag-documents'] })
      announce(`Indexed "${doc.title}" (${doc.chunk_count} chunks)`)
    },
  })

  const deleteDocMutation = useMutation({
    mutationFn: (docId: string) => api.deleteRagDocument(docId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rag-documents'] })
      announce('Document removed from Knowledge Base')
    },
  })

  function handleAsk(event: FormEvent) {
    event.preventDefault()
    const trimmed = question.trim()
    if (trimmed.length < 2 || askMutation.isPending) return
    askMutation.mutate(trimmed)
  }

  function handleAddDoc(event: FormEvent) {
    event.preventDefault()
    if (docTitle.trim().length < 2 || docContent.trim().length < 10 || addDocMutation.isPending) {
      return
    }
    addDocMutation.mutate({
      title: docTitle.trim(),
      content: docContent.trim(),
      source_type: docSource,
    })
  }

  async function handleFilePick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
      setDocTitle(docTitle.trim() || cleanName)
      setDocContent(text.slice(0, 40000))
      setDocSource('upload')
      announce(`Loaded ${file.name} — ready to index`)
    } catch {
      announce('Could not read that file. Try a .txt, .md, .csv, or .json file.')
    }
  }

  const overview = docsQuery.data
  const studioDocs = overview?.documents.filter((d) => d.source_type !== 'project') ?? []
  const projectDocs = overview?.documents.filter((d) => d.source_type === 'project') ?? []

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[12px] font-medium tracking-wide text-zinc-400 uppercase">
            <Database size={13} aria-hidden />
            Knowledge Base · RAG
          </p>
          <h1 className="mt-1 text-[26px] font-bold tracking-tight text-zinc-950">Knowledge Base</h1>
        </div>
        <Link to="/new" className="btn-primary py-2 text-[13.5px]">
          New request →
        </Link>
      </div>

      <div className="mb-6">
        <BuddyTip title="Your studio memory —">
          drop your studio pricing sheets, FAQs, contract policies, or tech notes below! I chunk and
          index them alongside all your BriefReady projects, retrieve the closest passages with
          hybrid BM25 + vector search, and answer using Groq with exact source citations.
        </BuddyTip>
      </div>

      {/* Compact Single-Line Metrics Bar (no 4 bulky cards) */}
      <div className="animate-card-enter float-card mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-slate-200/90 bg-white/95 px-5 py-3.5 text-[13px] shadow-xs">
        <span>
          <strong className="font-extrabold text-ink tabular-nums">
            {overview?.total_documents ?? 0}
          </strong>{' '}
          <span className="text-muted">
            indexed sources ({studioDocs.length} studio · {projectDocs.length} projects)
          </span>
        </span>
        <span className="text-line" aria-hidden>
          |
        </span>
        <span>
          <strong className="font-extrabold text-primary-dark tabular-nums">
            {overview?.total_chunks ?? 0}
          </strong>{' '}
          <span className="text-muted">vector chunks</span>
        </span>
        <span className="text-line" aria-hidden>
          |
        </span>
        <span>
          <strong className="font-extrabold text-confirmed tabular-nums">
            {overview?.cost_stats?.llm_calls_saved ?? 0}
          </strong>{' '}
          <span className="text-muted">AI calls saved</span>
        </span>
        <span className="text-line" aria-hidden>
          |
        </span>
        <span>
          <strong className="font-extrabold text-accent tabular-nums">
            {overview?.cost_stats?.support_auto_verified ?? 0}
          </strong>{' '}
          <span className="text-muted">auto-verified quotes</span>
        </span>
      </div>

      {/* Main Two-Column RAG Studio */}
      <div className="stagger-grid grid gap-6 lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)]">
        {/* Left: Ask Knowledge Base (RAG Q&A) */}
        <section aria-label="Ask Knowledge Base" className="float-card card flex flex-col p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <h2 className="flex items-center gap-2 text-[20px]">
              <Sparkles size={19} className="text-primary" aria-hidden />
              Ask Your Knowledge Base
            </h2>
            <div
              className="inline-flex rounded-full border border-line bg-canvas p-0.5 text-[12px] font-bold"
              role="group"
              aria-label="RAG answer mode"
            >
              <button
                type="button"
                className={`rounded-full px-3 py-1 transition-colors ${
                  mode === 'ai' ? 'bg-rail text-white' : 'text-muted hover:text-ink'
                }`}
                onClick={() => setMode('ai')}
              >
                AI Answer (20B)
              </button>
              <button
                type="button"
                className={`rounded-full px-3 py-1 transition-colors ${
                  mode === 'fast' ? 'bg-confirmed text-white' : 'text-muted hover:text-ink'
                }`}
                onClick={() => setMode('fast')}
              >
                Fast Search ($0)
              </button>
            </div>
          </div>

          <form onSubmit={handleAsk} className="mt-4">
            <label htmlFor="rag-question" className="sr-only">
              Ask a question across your documents and past projects
            </label>
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-56 flex-1">
                <Search
                  size={16}
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
                  aria-hidden
                />
                <input
                  id="rag-question"
                  className="field pl-10"
                  placeholder="Ask anything from your docs or past client projects..."
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="btn-primary px-4"
                disabled={question.trim().length < 2 || askMutation.isPending}
              >
                <Send size={15} aria-hidden />
                {askMutation.isPending ? 'Searching…' : 'Ask RAG'}
              </button>
            </div>
          </form>

          {/* Quick prompt chips */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {SAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="btn-chip text-[12px]"
                onClick={() => {
                  setQuestion(prompt)
                  askMutation.mutate(prompt)
                }}
              >
                {prompt}
              </button>
            ))}
          </div>

          {askMutation.isError && (
            <p role="alert" className="mt-3 text-[13.5px] font-medium text-missing">
              {errorMessage(askMutation.error)}
            </p>
          )}

          {/* RAG Answers Stream */}
          <div className="mt-5 flex-1 space-y-4">
            {history.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-canvas/60 p-6 text-center">
                <BookOpen size={26} className="mx-auto text-primary/70" aria-hidden />
                <p className="mt-2.5 text-[15px] font-bold">Ready to retrieve &amp; answer</p>
                <p className="mt-1 text-[13.5px] text-muted">
                  Ask a question above — BriefReady will search your indexed chunks and answer using
                  Groq with exact inline citations.
                </p>
              </div>
            ) : (
              history.map((res, idx) => (
                <article
                  key={`${res.query}-${idx}`}
                  className="animate-card-enter rounded-2xl border border-line bg-canvas/55 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[14.5px] font-bold text-primary">Q: {res.query}</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase">
                      <span
                        className={`rounded-full px-2.5 py-0.5 ${
                          res.grounded
                            ? 'bg-confirmed-bg text-confirmed'
                            : 'bg-unclear-bg text-unclear'
                        }`}
                      >
                        {res.grounded ? `Grounded · ${res.confidence}` : 'Not in docs'}
                      </span>
                      {res.cached ? (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-confirmed">
                          Cached ($0)
                        </span>
                      ) : !res.used_llm && res.grounded ? (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-confirmed">
                          Fast Search ($0)
                        </span>
                      ) : res.used_llm && res.model ? (
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-primary">
                          Groq · {res.model}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <p className="mt-3 text-[14.5px] leading-relaxed whitespace-pre-wrap text-ink">
                    {res.answer}
                  </p>

              {res.suggested_client_reply && (
                    <div className="mt-3.5 rounded-xl border border-zinc-200 bg-white p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11.5px] font-semibold text-zinc-500 uppercase">
                          Suggested reply to client
                        </p>
                        <button
                          type="button"
                          className="btn-chip py-0.5 text-[12px]"
                          onClick={() =>
                            void copy('Suggested reply', async () => res.suggested_client_reply ?? '')
                          }
                        >
                          <Copy size={11.5} aria-hidden />
                          Copy reply
                        </button>
                      </div>
                      <p className="mt-1.5 text-[13.5px] whitespace-pre-wrap text-ink/90">
                        {res.suggested_client_reply}
                      </p>
                    </div>
                  )}

                  {res.citations.length > 0 && (
                    <div className="mt-4 border-t border-line pt-3">
                      <p className="mb-2 text-[11.5px] font-bold tracking-wide text-muted uppercase">
                        Retrieved source citations ({res.citations.length})
                      </p>
                      <ul className="space-y-2">
                        {res.citations.map((c, cIdx) => (
                          <li
                            key={c.chunk_id}
                            className="rounded-xl border border-line bg-surface p-3 text-[13px]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 font-bold text-ink">
                                <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-rail text-[11px] text-white">
                                  {cIdx + 1}
                                </span>
                                {c.document_title}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-primary">
                                  {Math.round(c.score * 100)}% match
                                </span>
                                {c.project_id && (
                                  <Link
                                    to={`/p/${c.project_id}/review`}
                                    className="btn-text text-[12px]"
                                  >
                                    Open
                                    <ArrowUpRight size={12} aria-hidden />
                                  </Link>
                                )}
                              </div>
                            </div>
                            <p className="client-words mt-1.5 line-clamp-3 text-[13px] text-muted">
                              “{c.excerpt}”
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </section>

        {/* Right: Add Document & Indexed Library */}
        <div className="space-y-6">
          <section aria-label="Add Knowledge Base document" className="float-card card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-[19px]">
                <Upload size={18} className="text-primary" aria-hidden />
                Add to Knowledge Base
              </h2>
              <label className="btn-chip cursor-pointer text-[12px]">
                <Upload size={12} aria-hidden />
                Upload file (.txt / .md)
                <input
                  ref={fileRef}
                  type="file"
                  accept=".txt,.md,.markdown,.csv,.json,text/plain,text/markdown"
                  className="sr-only"
                  onChange={(e) => void handleFilePick(e)}
                />
              </label>
            </div>

            <form onSubmit={handleAddDoc} className="mt-4 space-y-3">
              <label className="block text-[13.5px] font-semibold">
                Document title
                <input
                  className="field mt-1 font-normal"
                  placeholder="e.g. Studio Pricing & Payment Terms 2027"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  required
                />
              </label>

              <label className="block text-[13.5px] font-semibold">
                Content
                <textarea
                  className="field mt-1 font-normal"
                  rows={5}
                  placeholder="Paste your pricing table, FAQ, delivery policy, onboarding checklist, or contract clauses..."
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  required
                />
              </label>

              {addDocMutation.isError && (
                <p role="alert" className="text-[13px] font-medium text-missing">
                  {errorMessage(addDocMutation.error)}
                </p>
              )}

              <button
                type="submit"
                className="btn-primary w-full justify-center"
                disabled={
                  docTitle.trim().length < 2 ||
                  docContent.trim().length < 10 ||
                  addDocMutation.isPending
                }
              >
                <CheckCircle2 size={16} aria-hidden />
                {addDocMutation.isPending ? 'Chunking & indexing…' : 'Index into RAG'}
              </button>
            </form>
          </section>

          {/* Indexed Documents List */}
          <section aria-label="Indexed sources" className="card p-5 sm:p-6">
            <h2 className="text-[18px]">Indexed Sources ({overview?.total_documents ?? 0})</h2>
            {docsQuery.isLoading && (
              <p className="mt-3 text-[14px] text-muted" role="status">
                Loading indexed documents…
              </p>
            )}
            {docsQuery.isError && (
              <p className="mt-3 text-[14px] text-missing" role="alert">
                {errorMessage(docsQuery.error)}
              </p>
            )}
            {overview && overview.documents.length === 0 && (
              <p className="mt-3 text-[14px] text-muted">
                No documents indexed yet — upload a studio doc above or analyse a client project.
              </p>
            )}
            {overview && overview.documents.length > 0 && (
              <ul className="mt-3.5 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                {overview.documents.map((doc) => (
                  <li
                    key={doc.id}
                    className="rounded-xl border border-line bg-canvas/70 p-3.5 text-[13.5px]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase ${
                              doc.source_type === 'project'
                                ? 'bg-indigo-100 text-primary'
                                : 'bg-emerald-100 text-confirmed'
                            }`}
                          >
                            {doc.source_type === 'project' ? (
                              <FolderKanban size={10.5} aria-hidden />
                            ) : (
                              <FileText size={10.5} aria-hidden />
                            )}
                            {doc.source_type === 'project' ? 'Project' : 'Studio Doc'}
                          </span>
                          <span className="text-[11.5px] font-semibold text-muted">
                            {doc.chunk_count} {doc.chunk_count === 1 ? 'chunk' : 'chunks'} ·{' '}
                            {formatDate(doc.updated_at)}
                          </span>
                        </div>
                        <p className="mt-1 font-bold text-ink">{doc.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted">
                          {doc.preview}
                        </p>
                      </div>

                      {doc.project_id ? (
                        <Link
                          to={`/p/${doc.project_id}/review`}
                          className="btn-chip flex-none py-1 text-[11.5px]"
                        >
                          Open
                          <ArrowUpRight size={11.5} aria-hidden />
                        </Link>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${doc.title}`}
                          className="tap rounded-lg p-1.5 text-muted transition-colors hover:bg-missing-bg hover:text-missing"
                          onClick={() => deleteDocMutation.mutate(doc.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
