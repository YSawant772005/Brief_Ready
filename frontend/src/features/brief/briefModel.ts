import type {
  ConfirmedItem,
  MissingItem,
  ProjectDetail,
  UnclearItem,
} from '../../api/types'
import { CHECKLIST_CATEGORIES } from '../../lib/labels'

export type OpenItem = UnclearItem | MissingItem

const clean = (text: string) => text.replace(/\s+/g, ' ').trim()

// Mirrors _confirmed_text in backend/app/services/brief.py so screen and copy match.
export function confirmedText(item: ConfirmedItem): string {
  const text = clean(item.user_text || item.statement)
  if (item.provenance === 'user_confirmed') {
    const label = clean(item.statement)
    if (!/[.!?]$/.test(label) && label !== text) return `${label}: ${text}`
  }
  return text
}

export function deliverablesFor(project: ProjectDetail): ConfirmedItem[] {
  return project.confirmed.filter(
    (i) => !i.dismissed && !i.is_exclusion && i.category === 'deliverable',
  )
}

// Mirrors _overview in backend/app/services/brief.py.
export function overviewText(deliverables: ConfirmedItem[]): string {
  if (deliverables.length === 0) return 'To be confirmed'
  if (deliverables.length === 1) return confirmedText(deliverables[0]!)
  const parts = deliverables.slice(0, 3).map((item) => {
    const text = confirmedText(item).replace(/\.$/, '')
    const label =
      item.provenance === 'user_confirmed'
        ? 'confirmed by you'
        : item.provenance === 'user_added'
          ? 'added by you'
          : item.user_text
            ? 'your wording'
            : ''
    return label ? `${text} (${label})` : text
  })
  const joined = parts.join('; ')
  if (deliverables.length <= 3) return `This project covers: ${joined}.`
  return `This project has ${deliverables.length} confirmed deliverables. They include: ${joined}.`
}

export function includedConfirmed(project: ProjectDetail): ConfirmedItem[] {
  return project.confirmed.filter((i) => !i.dismissed && !i.is_exclusion)
}

export function excludedConfirmed(project: ProjectDetail): ConfirmedItem[] {
  return project.confirmed.filter((i) => !i.dismissed && i.is_exclusion)
}

export function unresolvedItems(project: ProjectDetail): OpenItem[] {
  return [
    ...project.unclear.filter((i) => !i.dismissed),
    ...project.missing.filter((i) => !i.dismissed && i.importance >= 3),
  ]
}

export function checklistTasks(project: ProjectDetail): ConfirmedItem[] {
  return includedConfirmed(project).filter((i) => CHECKLIST_CATEGORIES.includes(i.category))
}

export function chosenQuestions(project: ProjectDetail) {
  return project.questions.filter((q) => q.included).sort((a, b) => a.rank - b.rank)
}
