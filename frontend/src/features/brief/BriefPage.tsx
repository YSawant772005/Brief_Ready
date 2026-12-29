import { ChevronDown } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { api } from '../../api/client'
import { errorMessage } from '../../api/errors'
import { useProject } from '../../api/queries'
import type { ConfirmedItem, ExportPart, ProjectDetail } from '../../api/types'
import { EditText } from '../../components/EditText'
import { ToBeConfirmed } from '../../components/StatusLabel'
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
import { Notes } from './Notes'

export function BriefPage() {
  const { id = '' } = useParams()
  const { data } = useProject(id)
  return data ? <Brief project={data} /> : null
}

export function Brief({ project }: { project: ProjectDetail }) {
  const actions = useItemActions(project.id)
  const [adding, setAdding] = useState(false)
  const included = includedConfirmed(project)
  const excluded = excludedConfirmed(project)
  const tasks = checklistTasks(project)
  const open = unresolvedItems(project)
  const questions = chosenQuestions(project)
  const deliverables = deliverablesFor(project)
  const partial = project.run.state === 'done_limited' || project.run.state === 'failed'

  return (
    <div className="mx-auto max-w-[1440px] gap-8 px-4 py-6 sm:px-6 min-[1100px]:grid min-[1100px]:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
      <section aria-labelledby="brief-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="brief-title">Project brief</h2>
          <CopyMenu project={project} />
        </div>
        {partial && (
          <p className="mt-3 rounded-lg border border-unclear bg-unclear-bg p-3 text-[14px]">
            This request was not fully analysed. This is a partial check, and nothing has been
            confirmed automatically from the client&apos;s message.
          </p>
        )}

        <div className="mt-6">
          <h3 className="font-semibold">Project overview</h3>
          <p className={`mt-1 ${deliverables.length === 0 ? 'font-semibold text-unclear' : ''}`}>
            {overviewText(deliverables)}
          </p>
        </div>

        {CATEGORIES.map(({ id, label }) => {
          const items = included.filter((i) => i.category === id)
          if (items.length === 0 && !ALWAYS_SHOWN.includes(id)) return null
          return (
            <div key={id} className="mt-6">
              <h3 className="mb-1 font-semibold">{label}</h3>
              {items.length > 0 ? (
                <ul>
                  {items.map((item) => (
                    <ConfirmedLine key={item.id} item={item} actions={actions} />
                  ))}
                </ul>
              ) : (
                <p className="font-semibold text-unclear">To be confirmed</p>
              )}
            </div>
          )
        })}

        {excluded.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-1 font-semibold">Not included</h3>
            <ul>
              {excluded.map((item) => (
                <ConfirmedLine key={item.id} item={item} actions={actions} />
              ))}
            </ul>
          </div>
        )}

        {open.length > 0 && (
          <div className="mt-6">
            <h3 className="font-semibold">Unresolved decisions</h3>
            <p className="text-[14px] text-muted">Not agreed yet. Kept out of the scope above.</p>
            <ul>
              {open.map((item) => {
                const why = 'reason_text' in item ? item.reason_text : item.why
                return (
                  <li key={item.id} className="row">
                    <p>
                      <ToBeConfirmed colon />
                      {item.user_text ?? item.statement}
                      {item.user_text !== null && (
                        <span className="ml-2 text-[13px] text-muted">Edited by you</span>
                      )}
                    </p>
                    {why && <p className="text-[13px] text-muted">{why}</p>}
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        {questions.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-1 font-semibold">Questions for the client</h3>
            <ol className="list-decimal space-y-1 pl-5">
              {questions.map((q) => (
                <li key={q.id}>{q.user_text ?? q.text}</li>
              ))}
            </ol>
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-x-5">
          <button type="button" className="btn-secondary" onClick={() => setAdding(true)}>
            Add a line
          </button>
          <Link to={`/p/${project.id}/questions`} className="btn-text self-center">
            Choose or edit questions
          </Link>
        </div>
      </section>

      <div className="mt-10 min-[1100px]:mt-0">
        <section aria-labelledby="checklist-title">
          <h2 id="checklist-title" className="mb-2">
            Checklist
          </h2>
          {tasks.length > 0 ? (
            <ul>
              {tasks.map((item) => (
                <li key={item.id} className="row flex gap-3">
                  <Tick
                    checked={item.done}
                    label={`Done: ${item.user_text ?? item.statement}`}
                    onChange={(done) => actions.setDone(item.id, done)}
                  />
                  <span>{item.user_text ?? item.statement}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No confirmed tasks yet.</p>
          )}
          {open.length > 0 && (
            <>
              <h3 className="mt-5 mb-1 font-semibold">Waiting for the client</h3>
              <ul className="mt-1">
                {open.map((item) => (
                  <li key={item.id} className="py-1">
                    <ToBeConfirmed colon />
                    {item.user_text ?? item.statement}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <Notes project={project} />
      </div>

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
    <li className="row">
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
        <p>{text}</p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 text-[13px]">
        {label && <strong>{label}</strong>}
        {item.user_text !== null && (
          <>
            <span className="text-muted">Edited by you</span>
            <button
              type="button"
              className="btn-text"
              onClick={() => void actions.restoreText(item.id)}
            >
              Restore original
            </button>
          </>
        )}
        <button type="button" className="btn-text" onClick={() => setEditing(true)}>
          Edit<span className="sr-only">: {text}</span>
        </button>
        {(quotes.length > 0 || item.confirmation_note) && (
          <button
            type="button"
            className="btn-text"
            aria-expanded={source}
            onClick={() => setSource(!source)}
          >
            {source ? 'Hide source' : 'Show source'}
            <span className="sr-only">: {text}</span>
          </button>
        )}
      </div>
      {source && (
        <div className="mt-1 border-l-2 border-line pl-3">
          {item.confirmation_note && (
            <p>
              {label}: {item.confirmation_note}
            </p>
          )}
          {quotes.length > 0 && (
            <p className="text-[13px] text-muted">
              {byYou ? 'The client had written:' : 'The client wrote:'}
            </p>
          )}
          {quotes.map((e) => (
            <p key={`${e.start}-${e.end}`} className="client-words">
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

function CopyMenu({ project }: { project: ProjectDetail }) {
  const copy = useCopy()
  const announce = useAnnounce()
  const item = 'tap flex cursor-pointer items-center rounded px-3 py-1.5 data-highlighted:bg-canvas'

  async function download() {
    try {
      const file = await api.export(project.id, 'all', 'markdown')
      downloadFile(file.filename, file.content)
      announce('Download started')
    } catch (error) {
      announce(`Not downloaded. ${errorMessage(error)}`)
    }
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="btn-primary">
        Copy
        <ChevronDown size={16} aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          className="z-30 min-w-56 rounded-lg border border-line bg-surface p-1 shadow-lg"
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
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item className={item} onSelect={() => void download()}>
            Download Markdown
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
