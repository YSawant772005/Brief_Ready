// Development only, enabled with VITE_MOCK=1. It always answers with the bakery demo.
import { FALLBACK_SAMPLES } from '../../features/home/samples'
import { setTransport } from '../client'
import type { ConfirmedItem, ProjectDetail, RunState } from '../types'
import { bakeryProject, recount } from './bakery'

const STAGES: RunState[] = ['extracting', 'verifying', 'discovering']
const STAGE_MS = 1500

let project: ProjectDetail | null = bakeryProject()
let startedAt = 0

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fail = (status: number, code: string, message: string) =>
  json({ error: { code, message, field: null, request_id: 'mock' } }, status)

function current(): ProjectDetail {
  const state = STAGES[Math.floor((Date.now() - startedAt) / STAGE_MS)]
  if (!state) return project!
  return {
    ...project!,
    run: { ...project!.run, state },
    confirmed: [],
    unclear: [],
    missing: [],
    conflicts: [],
    questions: [],
    blocked_claims: [],
  }
}

function exportText(part: string): string {
  const p = project!
  const text = (i: { user_text: string | null; statement: string }) => i.user_text ?? i.statement
  const asked = p.questions.filter((q) => q.included)
  const questions = `Hi,\n\nA few questions before I start:\n\n${asked
    .map((q, n) => `${n + 1}. ${q.user_text ?? q.text}`)
    .join('\n')}\n\nThanks!`
  const brief = [
    `Project brief: ${p.title}`,
    ...p.confirmed.filter((i) => !i.dismissed).map((i) => `- ${text(i)}`),
    ...[...p.unclear, ...p.missing.filter((i) => i.importance >= 3)]
      .filter((i) => !i.dismissed)
      .map((i) => `- To be confirmed: ${text(i)}`),
  ].join('\n')
  if (part === 'questions') return questions
  if (part === 'checklist') {
    const tasks = p.confirmed.filter(
      (i) =>
        !i.dismissed &&
        !i.is_exclusion &&
        ['deliverable', 'feature', 'quality', 'design'].includes(i.category),
    )
    return [
      `Checklist: ${p.title}`,
      'To do:',
      ...tasks.map((i) => `[ ] ${text(i)}`),
      'Waiting for the client:',
      ...[...p.unclear, ...p.missing.filter((i) => i.importance >= 3)]
        .filter((i) => !i.dismissed)
        .map((i) => `- To be confirmed: ${text(i)}`),
    ].join('\n')
  }
  if (part === 'all') return `${brief}\n\n${questions}`
  return brief
}

function settle(itemId: string, answer: string, note: string | null = null): void {
  const p = project!
  const item = [...p.unclear, ...p.missing].find((i) => i.id === itemId)!
  const settled: ConfirmedItem = {
    id: item.id,
    category: item.category,
    statement: item.statement,
    user_text: answer,
    dismissed: false,
    version: item.version + 1,
    provenance: 'user_confirmed',
    evidence: 'evidence' in item ? item.evidence.map((e) => ({ ...e, role: 'support' })) : [],
    replaces_text: null,
    date_hint: null,
    confirmation_note: note,
    is_exclusion: false,
    can_reopen: true,
    done: false,
  }
  p.confirmed.push(settled)
  p.unclear = p.unclear.filter((i) => i.id !== itemId)
  p.missing = p.missing.filter((i) => i.id !== itemId)
  p.conflicts = p.conflicts.filter((c) => c.item_id !== itemId)
  p.questions = p.questions.filter((q) => q.item_id !== itemId)
}

async function handle(url: string, init: RequestInit): Promise<Response> {
  const { pathname, searchParams } = new URL(url, window.location.origin)
  const path = pathname.replace('/api/v1', '')
  const method = init.method ?? 'GET'
  const body = init.body ? JSON.parse(init.body as string) : {}
  const [, resource, id, action] = path.split('/')

  if (path === '/health') return json({ status: 'ok' })
  if (path === '/samples') return json(FALLBACK_SAMPLES)
  if (path === '/workspace') {
    project = null
    return new Response(null, { status: 204 })
  }
  if (path === '/projects' && method === 'POST') {
    project = bakeryProject()
    startedAt = Date.now()
    return json({ project_id: project.id, run: current().run }, 202)
  }
  if (path === '/projects') {
    if (!project) return json([])
    const { id, title, created_at, expires_at, run, summary } = current()
    return json([{ id, title, created_at, expires_at, state: run.state, summary }])
  }
  if (!project) return fail(404, 'NOT_FOUND', 'Not found.')

  if (resource === 'projects') {
    if (id !== project.id) return fail(404, 'NOT_FOUND', 'Not found.')
    if (method === 'DELETE') {
      project = null
      return new Response(null, { status: 204 })
    }
    if (action === 'run') return json(current().run)
    if (action === 'export') {
      return json({ content: exportText(searchParams.get('part')!), filename: 'brief.md' })
    }
    if (action === 'items') {
      project.confirmed.push({
        id: `a${Date.now()}`,
        category: body.category,
        statement: body.text,
        user_text: null,
        dismissed: false,
        version: 1,
        provenance: 'user_added',
        evidence: [],
        replaces_text: null,
        date_hint: null,
        confirmation_note: body.note,
        is_exclusion: false,
        can_reopen: false,
        done: false,
      })
    }
    if (method === 'PATCH') {
      if (body.notes !== undefined) project.notes = body.notes
      if (body.project_type) {
        project.project_type = { id: body.project_type, label: body.project_type, source: 'user' }
      }
    }
  }
  if (resource === 'items') {
    const item = [...project.confirmed, ...project.unclear, ...project.missing].find(
      (i) => i.id === id,
    )
    if (!item) return fail(404, 'NOT_FOUND', 'Not found.')
    if (body.version !== item.version) {
      return fail(409, 'VERSION_CONFLICT', 'This was changed elsewhere.')
    }
    if (action === 'confirm') settle(item.id, body.answer, body.note)
    else if (action === 'reopen') {
      const original = bakeryProject()
      const unclear = original.unclear.find((i) => i.id === id)
      const missing = original.missing.find((i) => i.id === id)
      project.confirmed = project.confirmed.filter((i) => i.id !== id)
      if (unclear) project.unclear.push({ ...unclear, conflict_id: null })
      if (missing) project.missing.push(missing)
    } else {
      const change = { ...body }
      delete change.version
      Object.assign(item, change, { version: item.version + 1 })
    }
  }
  if (resource === 'conflicts') {
    const conflict = project.conflicts.find((c) => c.id === id)!
    const side = body.choice === 'kept_a' ? conflict.side_a : conflict.side_b
    settle(conflict.item_id, body.choice === 'other' ? body.answer : side.statement, body.note)
  }
  if (resource === 'questions') {
    Object.assign(project.questions.find((q) => q.id === id)!, body)
  }
  recount(project)
  return json(current(), method === 'POST' && action === 'items' ? 201 : 200)
}

export function installMock(): void {
  setTransport(handle)
}
