import { describe, expect, it } from 'vitest'
import { codePointLength, codePointSlice, segmentText, type TextRange } from './textRanges'

const range = (start: number, end: number, style: TextRange['style'], itemId: string) => ({
  start,
  end,
  style,
  itemId,
})

describe('textRanges', () => {
  const text = 'Hi 👋🎂\nBudget is ₹40,000.\nThanks'

  it('counts and slices by code point, not UTF-16 unit', () => {
    expect(codePointLength('👋🎂')).toBe(2)
    const start = codePointLength(text.slice(0, text.indexOf('Budget')))
    expect(codePointSlice(text, start, start + 17)).toBe('Budget is ₹40,000')
  })

  it('places marks correctly after emoji and across newlines', () => {
    const start = Array.from(text).indexOf('B')
    const segments = segmentText(text, [range(start, start + 17, 'confirmed', 'a')])
    expect(segments.map((s) => s.text)).toEqual(['Hi 👋🎂\n', 'Budget is ₹40,000', '.\nThanks'])
    expect(segments[1]).toMatchObject({ style: 'confirmed', itemIds: ['a'] })
    expect(segments.map((s) => s.text).join('')).toBe(text)
  })

  it('gives overlaps the most cautious style', () => {
    const segments = segmentText('abcdef', [
      range(0, 6, 'confirmed', 'c'),
      range(1, 5, 'unclear', 'u'),
      range(2, 3, 'conflict', 'x'),
    ])
    expect(segments.map((s) => [s.text, s.style])).toEqual([
      ['a', 'confirmed'],
      ['b', 'unclear'],
      ['c', 'conflict'],
      ['de', 'unclear'],
      ['f', 'confirmed'],
    ])
    expect(segments[2]!.itemIds).toEqual(['x', 'u', 'c'])
  })

  it('ignores empty or out-of-range positions', () => {
    expect(segmentText('ab', [range(5, 9, 'confirmed', 'a'), range(1, 1, 'unclear', 'b')])).toEqual([
      { text: 'ab', style: null, itemIds: [] },
    ])
  })
})
