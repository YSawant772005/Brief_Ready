import {
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  FileCheck2,
  FileSpreadsheet,
  HelpCircle,
  ListChecks,
  Pencil,
  Plus,
  Quote,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import { useProject } from '../../api/queries'
import type { ConfirmedItem, ExportPart, ProjectDetail } from '../../api/types'
import { EditText } from '../../components/EditText'
import { Tick } from '../../components/Tick'
import { useAnnounce, useCopy } from '../../components/toastContext'
import { downloadFile } from '../../lib/clipboard'
import { ALWAYS_SHOWN, CATEGORIES } from '../../lib/labels'
import { useItemActions, type ItemActions } from '../project/useItemActions'
import { AddItemDialog } from '../review/dialogs'
import {
  checklistTasks,
  chosenQuestions,
  confirmedText,
  deliverablesFor,
  excludedConfirmed,
  includedConfirmed,
  overviewText,
  unresolvedItems,
} from './briefModel'
import { FinalDocumentStudio, type InitialDocumentOptions } from './FinalDocumentStudio'
import { Notes } from './Notes'

export function BriefPage() {
  const { id = '' } = useParams()
  const { data } = useProject(id)
  return data ? <Brief project={data} /> : null
}

type BriefMode = 'brief' | 'document'

interface BriefNavState extends InitialDocumentOptions {
  tab?: BriefMode
}

export function Brief({ project }: { project: ProjectDetail }) {
  const location = useLocation()
  const navState = (location.state as BriefNavState | null) ?? undefined
  const actions = useItemActions(project.id)
  const announce = useAnnounce()
  const [mode, setMode] = useState<BriefMode>(navState?.tab === 'document' ? 'document' : 'brief')
  const [adding, setAdding] = useState(false)
  const [showAllWaiting, setShowAllWaiting] = useState(false)

  const included = includedConfirmed(project)
  const excluded = excludedConfirmed(project)
  const tasks = checklistTasks(project)
  const doneCount = tasks.filter((t) => t.done).length
  const taskPct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0
  const open = unresolvedItems(project)
  const questions = chosenQuestions(project)
  const deliverables = deliverablesFor(project)
  const partial = project.run.state === 'done_limited' || project.run.state === 'failed'

  const populatedSections = CATEGORIES.map((cat) => ({
    ...cat,
    items: included.filter((i) => i.category === cat.id),
  })).filter((s) => s.items.length > 0)

  const pendingSections = CATEGORIES.filter(
    (cat) => ALWAYS_SHOWN.includes(cat.id) && !included.some((i) => i.category === cat.id),
  )

  const visibleWaiting = showAllWaiting ? open : open.slice(0, 6)

  async function downloadMarkdown() {
    try {
      const file = await api.export(project.id, 'all', 'markdown')
      downloadFile(file.filename, file.content)
      announce('Download started')
    } catch (error) {
      announce(`Not downloaded. ${errorMessage(error)}`)
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      {/* MODE SWITCHER: WORKING BRIEF vs FINAL REQUIREMENTS DOCUMENT */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200/85 bg-white/95 p-1 shadow-2xs"
          role="tablist"
          aria-label="Document view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'brief'}
            onClick={() => setMode('brief')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all ${
              mode === 'brief'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
            }`}
          >
            <FileCheck2 size={14} aria-hidden />
            Working Brief &amp; Checklist
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'document'}
            onClick={() => setMode('document')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all ${
              mode === 'document'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
            }`}
          >
            <FileSpreadsheet size={14} aria-hidden />
            Final Requirements Document (PDF / SOW)
          </button>
        </div>

        <Link
          to={`/p/${project.id}/estimate`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200/80 bg-blue-50/75 px-3.5 py-1.5 text-[12.5px] font-semibold text-blue-700 transition-colors hover:bg-blue-100/80"
        >
          <TrendingUp size={13.5} aria-hidden />
          Check Market Value
        </Link>
      </div>

      {mode === 'document' ? (
        <FinalDocumentStudio project={project} initial={navState} />
      ) : (
      <div className="stagger-grid items-start gap-6 lg:grid lg:grid-cols-[minmax(0,66fr)_minmax(0,34fr)]">
        {/* LEFT: EXECUTIVE CLIENT-READY BRIEF DOCUMENT */}
        <section
          aria-labelledby="brief-title"
          className="animate-card-enter overflow-hidden rounded-2xl border border-slate-200/85 bg-white/95 shadow-[0_18px_44px_-24px_rgba(37,99,235,0.16),0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-md"
        >
          {/* Document Masthead */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 bg-gradient-to-r from-blue-50/75 via-white to-indigo-50/50 px-6 py-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.45)]">
                <FileCheck2 size={18} aria-hidden />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="brief-title"
                    className="text-[17px] font-bold tracking-tight text-slate-950"
                  >
                    Project brief
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/90 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 tabular-nums">
                    <CheckCircle2 size={11.5} aria-hidden />
                    {included.length} confirmed
                  </span>
                  {open.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/90 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 tabular-nums">
                      <Clock size={11.5} aria-hidden />
                      {open.length} pending
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[12.5px] text-slate-500">
                  Quote-verified client scope · Ready to share, copy, or export
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn-secondary py-1.5 px-3 text-[13px]"
                onClick={() => void downloadMarkdown()}
              >
                <Download size={14} aria-hidden />
                Markdown
              </button>
              <CopyMenu project={project} onDownload={() => void downloadMarkdown()} />
            </div>
          </div>

          <div className="space-y-6 p-5 sm:p-6">
            {partial && (
              <p className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-[13.5px] font-medium text-amber-900">
                This request was not fully analysed. This is a partial check, and nothing has been
                confirmed automatically from the client&apos;s message.
              </p>
            )}

            {/* Spotlight Overview Card */}
            <div className="rounded-2xl border border-blue-200/75 border-l-[3px] border-l-blue-600 bg-gradient-to-r from-blue-50/55 via-white to-slate-50/50 p-4 sm:p-5">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold tracking-wider text-blue-700 uppercase">
                <Sparkles size={12.5} aria-hidden />
                Project overview
              </div>
              <p
                className={`mt-1.5 text-[15.5px] leading-relaxed ${
                  deliverables.length === 0
                    ? 'font-semibold text-amber-700'
                    : 'font-semibold text-slate-900'
                }`}
              >
                {overviewText(deliverables)}
              </p>
            </div>

            {/* CONFIRMED SCOPE SECTIONS — Clean 2-Column Executive Grid */}
            {populatedSections.length > 0 && (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-emerald-700 uppercase">
                    <CheckCircle2 size={13.5} aria-hidden />
                    Confirmed scope
                  </h3>
                  <span className="text-[12px] text-slate-400">
                    Backed by verified client quotes
                  </span>
                </div>

                <div className="stagger-grid grid gap-4 md:grid-cols-2">
                  {populatedSections.map(({ id, label, items }) => (
                    <div
                      key={id}
                      className="float-card rounded-2xl border border-emerald-200/75 bg-emerald-50/20 p-4"
                    >
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <h4 className="text-[12px] font-bold tracking-wider text-slate-700 uppercase">
                          {label}
                        </h4>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 tabular-nums">
                          {items.length}
                        </span>
                      </div>
                      <ul className="space-y-2.5">
                        {items.map((item) => (
                          <ConfirmedLine key={item.id} item={item} actions={actions} />
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PENDING SECTIONS — Compact Tidy 2/3-Column Grid (No Vertical Wall!) */}
            {pendingSections.length > 0 && (
              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-[12px] font-bold tracking-wider text-slate-400 uppercase">
                    Still to be confirmed
                  </h3>
                  <Link
                    to={`/p/${project.id}/reply`}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Ask in 1-to-1 chat
                    <ArrowRight size={12} aria-hidden />
                  </Link>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {pendingSections.map(({ id, label }) => (
                    <div
                      key={id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-amber-300/70 bg-amber-50/35 px-3.5 py-2.5"
                    >
                      <span className="text-[12.5px] font-bold text-slate-700">{label}</span>
                      <span className="shrink-0 rounded-full bg-amber-100/90 px-2 py-0.5 text-[10.5px] font-bold text-amber-800">
                        To be confirmed
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* NOT INCLUDED (Exclusions) */}
            {excluded.length > 0 && (
              <div className="rounded-2xl border border-rose-200/75 bg-rose-50/25 p-4">
                <h3 className="mb-2.5 flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-rose-700 uppercase">
                  <Ban size={13.5} aria-hidden />
                  Not included
                </h3>
                <ul className="grid gap-2.5 md:grid-cols-2">
                  {excluded.map((item) => (
                    <ConfirmedLine key={item.id} item={item} actions={actions} />
                  ))}
                </ul>
              </div>
            )}

            {/* UNRESOLVED DECISIONS — Compact 2-Column Scannable Grid */}
            {open.length > 0 && (
              <div className="border-t border-slate-100 pt-5">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-bold text-slate-900">Unresolved decisions</h3>
                    <p className="text-[12.5px] text-slate-500">
                      Not agreed yet — safely kept out of the confirmed scope above.
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100/90 px-2.5 py-0.5 text-[11.5px] font-bold text-amber-800 tabular-nums">
                    {open.length} open
                  </span>
                </div>
                <ul className="stagger-list grid gap-2.5 sm:grid-cols-2">
                  {open.map((item) => {
                    const why = 'reason_text' in item ? item.reason_text : item.why
                    return (
                      <li
                        key={item.id}
                        className="rounded-xl border border-slate-200/85 border-l-[3px] border-l-amber-400 bg-slate-50/55 px-3.5 py-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[13.5px] leading-snug font-semibold text-slate-800">
                            {item.user_text ?? item.statement}
                          </p>
                          <span className="shrink-0 rounded-md bg-amber-100/85 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            To be confirmed
                          </span>
                        </div>
                        {item.user_text !== null && (
                          <span className="mt-1 inline-block text-[11.5px] text-slate-400">
                            Edited by you
                          </span>
                        )}
                        {why && (
                          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">{why}</p>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {/* QUESTIONS FOR THE CLIENT */}
            {questions.length > 0 && (
              <div className="rounded-2xl border border-blue-200/70 bg-blue-50/35 p-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-[14px] font-bold text-slate-900">
                    <HelpCircle size={15} className="text-blue-600" aria-hidden />
                    Questions for the client
                  </h3>
                  <Link
                    to={`/p/${project.id}/reply`}
                    className="text-[12px] font-semibold text-blue-700 hover:underline"
                  >
                    Send in 1-to-1 chat →
                  </Link>
                </div>
                <ol className="list-decimal space-y-1.5 pl-5 text-[13.5px] text-slate-700">
                  {questions.map((q) => (
                    <li key={q.id}>{q.user_text ?? q.text}</li>
                  ))}
                </ol>
              </div>
            )}

            {/* Document Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                className="btn-secondary py-1.5 text-[13px]"
                onClick={() => setAdding(true)}
              >
                <Plus size={15} aria-hidden />
                Add a confirmed line
              </button>
              <Link
                to={`/p/${project.id}/reply`}
                className="group btn-primary py-1.5 text-[13px]"
              >
                Continue 1-to-1 chat
                <ArrowRight
                  size={14}
                  className="transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            </div>
          </div>
        </section>

        {/* RIGHT: ACTIONABLE CHECKLIST + NOTES */}
        <div className="mt-6 space-y-5 lg:sticky lg:top-20 lg:mt-0">
          <section
            aria-labelledby="checklist-title"
            className="animate-card-enter overflow-hidden rounded-2xl border border-slate-200/85 bg-white/95 shadow-[0_14px_34px_-20px_rgba(37,99,235,0.14),0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-md"
          >
            {/* Checklist Header */}
            <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="checklist-title"
                  className="flex items-center gap-2 text-[15.5px] font-bold text-slate-950"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                    <ListChecks size={15} aria-hidden />
                  </span>
                  Checklist
                </h2>
                {tasks.length > 0 && (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[12px] font-bold text-emerald-700 tabular-nums">
                    {doneCount}/{tasks.length} done
                  </span>
                )}
              </div>

              {tasks.length > 0 && (
                <div className="mt-3 flex items-center gap-2.5">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/90">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500 ease-out"
                      style={{ width: `${taskPct}%` }}
                    />
                  </div>
                  <span className="text-[11.5px] font-bold text-slate-500 tabular-nums">
                    {taskPct}%
                  </span>
                </div>
              )}
            </div>

            <div className="p-5">
              {tasks.length > 0 ? (
                <ul className="stagger-list space-y-2">
                  {tasks.map((item) => (
                    <li
                      key={item.id}
                      className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 transition-all ${
                        item.done
                          ? 'border-emerald-200/80 bg-emerald-50/40'
                          : 'border-slate-200/90 bg-white hover:border-blue-300/80 hover:bg-blue-50/20'
                      }`}
                    >
                      <Tick
                        checked={item.done}
                        label={`Done: ${item.user_text ?? item.statement}`}
                        onChange={(done) => actions.setDone(item.id, done)}
                      />
                      <span
                        className={`text-[13.5px] leading-snug ${
                          item.done
                            ? 'text-slate-400 line-through'
                            : 'font-medium text-slate-800'
                        }`}
                      >
                        {item.user_text ?? item.statement}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-[13px] text-slate-500">
                  No confirmed tasks yet — they appear here as soon as the client confirms scope.
                </div>
              )}

              {/* Clean, Quiet "Waiting for the client" List (No Yellow Pill Spam!) */}
              {open.length > 0 && (
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <h3 className="text-[11.5px] font-bold tracking-wider text-slate-400 uppercase">
                      Waiting for the client
                    </h3>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 tabular-nums">
                      {open.length}
                    </span>
                  </div>

                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/75 bg-slate-50/50 px-3">
                    {visibleWaiting.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start gap-2.5 py-2 text-[13px] text-slate-600"
                      >
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400"
                          aria-hidden
                        />
                        <span className="leading-snug">{item.user_text ?? item.statement}</span>
                      </li>
                    ))}
                  </ul>

                  {open.length > 6 && (
                    <button
                      type="button"
                      className="mt-2.5 flex w-full items-center justify-center rounded-lg border border-slate-200 bg-white py-1.5 text-[12px] font-semibold text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-700"
                      onClick={() => setShowAllWaiting(!showAllWaiting)}
                    >
                      {showAllWaiting
                        ? 'Show fewer'
                        : `Show all ${open.length} waiting items`}
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Notes Card */}
          <div className="animate-card-enter overflow-hidden rounded-2xl border border-slate-200/85 bg-white/95 p-5 shadow-[0_14px_34px_-20px_rgba(37,99,235,0.12),0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-md">
            <Notes project={project} />
          </div>
        </div>
      </div>
      )}

      {adding && (
        <AddItemDialog projectId={project.id} title="Add a line" onClose={() => setAdding(false)} />
      )}
    </div>
  )
}

function ConfirmedLine({ item, actions }: { item: ConfirmedItem; actions: ItemActions }) {
  const [editing, setEditing] = useState(false)
  const [source, setSource] = useState(false)
  const text = confirmedText(item)
  const editStart = item.user_text ?? item.statement
  const byYou = item.provenance === 'user_confirmed'
  const label = byYou ? 'Confirmed by you' : item.provenance === 'user_added' ? 'Added by you' : null
  const quotes = item.evidence.filter((e) => e.role !== 'replaced')

  return (
    <li className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
      {editing ? (
        <EditText
          label={`Wording for: ${editStart}`}
          initial={editStart}
          current={editStart}
          version={item.version}
          onSave={(next, version) =>
            actions.saveText(item.id, next === editStart ? null : next, version)
          }
          onClose={() => setEditing(false)}
        />
      ) : (
        <p className="text-[14px] leading-snug font-semibold text-slate-900">{text}</p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
        {label && (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
            {label}
          </span>
        )}
        {item.user_text !== null && (
          <>
            <span className="text-slate-400">Edited</span>
            <button
              type="button"
              className="font-semibold text-slate-500 hover:text-slate-900"
              onClick={() => void actions.restoreText(item.id)}
            >
              Restore
            </button>
          </>
        )}
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          onClick={() => setEditing(true)}
        >
          <Pencil size={11.5} aria-hidden />
          Edit<span className="sr-only">: {text}</span>
        </button>
        {(quotes.length > 0 || item.confirmation_note) && (
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-blue-600 transition-colors hover:bg-blue-50 hover:text-blue-700"
            aria-expanded={source}
            onClick={() => setSource(!source)}
          >
            <Quote size={11.5} aria-hidden />
            {source ? 'Hide source' : 'Show source'}
            <span className="sr-only">: {text}</span>
          </button>
        )}
      </div>

      {source && (
        <div className="mt-2.5 rounded-xl border border-blue-200/70 bg-blue-50/40 px-3 py-2">
          {item.confirmation_note && (
            <p className="text-[12.5px] font-medium text-slate-700">
              {label}: {item.confirmation_note}
            </p>
          )}
          {quotes.length > 0 && (
            <p className="text-[11px] font-bold tracking-wide text-slate-400 uppercase">
              {byYou ? 'Client originally wrote' : 'Exact client quote'}
            </p>
          )}
          {quotes.map((e) => (
            <p key={`${e.start}-${e.end}`} className="client-words mt-0.5 text-[14px] text-slate-800">
              “{e.quote}”
            </p>
          ))}
        </div>
      )}
    </li>
  )
}

const COPY_OPTIONS: { part: ExportPart; label: string; name: string }[] = [
  { part: 'brief', label: 'Copy brief', name: 'Brief' },
  { part: 'checklist', label: 'Copy checklist', name: 'Checklist' },
  { part: 'questions', label: 'Copy questions', name: 'Questions' },
  { part: 'all', label: 'Copy everything', name: 'Everything' },
]

function CopyMenu({ project, onDownload }: { project: ProjectDetail; onDownload: () => void }) {
  const copy = useCopy()
  const item =
    'tap flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-medium text-slate-700 data-highlighted:bg-blue-50 data-highlighted:text-blue-700'

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="btn-primary py-1.5 px-3.5 text-[13px]">
        <Copy size={14} aria-hidden />
        Copy
        <ChevronDown size={14} aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-30 min-w-52 rounded-xl border border-slate-200/90 bg-white p-1.5 text-slate-900 shadow-xl shadow-slate-900/10"
        >
          {COPY_OPTIONS.map(({ part, label, name }) => (
            <DropdownMenu.Item
              key={part}
              className={item}
              onSelect={() =>
                copy(name, async () => (await api.export(project.id, part, 'text')).content)
              }
            >
              {label}
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-slate-100" />
          <DropdownMenu.Item className={item} onSelect={onDownload}>
            <Download size={13.5} aria-hidden />
            Download Markdown
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
