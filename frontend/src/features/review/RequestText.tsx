import { segmentText, type MarkStyle, type TextRange } from '../../lib/textRanges'

const NAMES: Record<MarkStyle, string> = {
  confirmed: 'Confirmed',
  unclear: 'Unclear',
  conflict: 'Conflict',
  source: 'Source',
}

export function RequestText({
  text,
  ranges,
  selected,
  onSelect,
}: {
  text: string
  ranges: TextRange[]
  selected: string | null
  onSelect: (itemIds: string[]) => void
}) {
  return (
    <>
      <p className="client-words leading-8 whitespace-pre-wrap">
        {segmentText(text, ranges).map((segment, index) =>
          segment.style ? (
            // A real button cannot wrap across lines.
            <span
              key={index}
              role="button"
              tabIndex={0}
              className={`mark mark-${segment.style}`}
              aria-label={`${NAMES[segment.style]}: ${segment.text}`}
              data-items={segment.itemIds.join(' ')}
              data-selected={selected !== null && segment.itemIds.includes(selected)}
              onClick={() => onSelect(segment.itemIds)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelect(segment.itemIds)
                }
              }}
            >
              {segment.text}
            </span>
          ) : (
            <span key={index}>{segment.text}</span>
          ),
        )}
      </p>
      <ul
        aria-label="Key"
        className="mt-6 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-4 text-[13px] text-muted"
      >
        <li>
          <span className="mark mark-confirmed cursor-auto text-ink">Solid</span> confirmed
        </li>
        <li>
          <span className="mark mark-unclear cursor-auto text-ink">Dashed</span> unclear
        </li>
        <li>
          <span className="mark mark-conflict cursor-auto text-ink">Double</span> conflict
        </li>
        {ranges.some((range) => range.style === 'source') && (
          <li>
            <span className="mark mark-source cursor-auto text-ink">Dotted</span> behind your answer
          </li>
        )}
      </ul>
    </>
  )
}
