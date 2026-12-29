// The API counts positions in Unicode code points; JS strings count UTF-16 units.
// This is the only place that converts between them.

export type MarkStyle = 'conflict' | 'unclear' | 'confirmed' | 'source'

export interface TextRange {
  /** Code points, start included, end excluded. */
  start: number
  end: number
  style: MarkStyle
  itemId: string
}

export interface Segment {
  text: string
  style: MarkStyle | null
  itemIds: string[]
}

// Most cautious first. 'source' is wording behind an answer the user gave.
const CAUTION: MarkStyle[] = ['conflict', 'unclear', 'confirmed', 'source']

export function codePointLength(text: string): number {
  return Array.from(text).length
}

export function codePointSlice(text: string, start: number, end: number): string {
  return Array.from(text).slice(start, end).join('')
}

export function segmentText(text: string, ranges: TextRange[]): Segment[] {
  const points = Array.from(text)
  const clamp = (n: number) => Math.max(0, Math.min(points.length, n))
  const usable = ranges
    .map((range) => ({ ...range, start: clamp(range.start), end: clamp(range.end) }))
    .filter((range) => range.end > range.start)

  const cuts = [...new Set([0, points.length, ...usable.flatMap((r) => [r.start, r.end])])].sort(
    (a, b) => a - b,
  )

  return cuts.slice(0, -1).map((start, index) => {
    const end = cuts[index + 1]!
    const covering = usable
      .filter((r) => r.start <= start && r.end >= end)
      .sort((a, b) => CAUTION.indexOf(a.style) - CAUTION.indexOf(b.style))
    return {
      text: points.slice(start, end).join(''),
      style: covering[0]?.style ?? null,
      itemIds: [...new Set(covering.map((r) => r.itemId))],
    }
  })
}
