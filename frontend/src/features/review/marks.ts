import type { Evidence, ProjectDetail } from '../../api/types'
import type { MarkStyle, TextRange } from '../../lib/textRanges'

const isConflictRole = (e: Evidence) => e.role === 'conflict_a' || e.role === 'conflict_b'

export function marksFor(project: ProjectDetail): TextRange[] {
  const ranges: TextRange[] = []
  const add = (itemId: string, e: Evidence, style: MarkStyle) =>
    // Replaced wording no longer holds, so it is never underlined.
    e.role !== 'replaced' && ranges.push({ start: e.start, end: e.end, itemId, style })

  for (const item of project.confirmed) {
    if (item.dismissed) continue
    const firm = item.provenance === 'client_request'
    for (const e of item.evidence) {
      // Only wording the client said firmly may look confirmed.
      add(
        item.id,
        e,
        isConflictRole(e) && firm ? 'conflict' : firm && e.role === 'support' ? 'confirmed' : 'source',
      )
    }
  }
  for (const item of project.unclear) {
    if (item.dismissed) continue
    for (const e of item.evidence) {
      add(item.id, e, item.conflict_id || isConflictRole(e) ? 'conflict' : 'unclear')
    }
  }
  const dismissed = new Set(project.unclear.filter((i) => i.dismissed).map((i) => i.id))
  for (const conflict of project.conflicts) {
    if (dismissed.has(conflict.item_id)) continue
    for (const e of [...conflict.side_a.evidence, ...conflict.side_b.evidence]) {
      add(conflict.item_id, e, 'conflict')
    }
  }
  return ranges
}
