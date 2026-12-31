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
    <p className="text-[15px] leading-[2] font-normal text-slate-700 whitespace-pre-wrap">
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
  )
}
