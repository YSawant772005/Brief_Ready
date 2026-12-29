import type { BlockedClaimView } from '../../api/types'

export function BlockedPanel({ claims }: { claims: BlockedClaimView[] }) {
  if (claims.length === 0) return null
  return (
    <details>
      <summary className="tap py-2 font-semibold">Blocked by evidence checks ({claims.length})</summary>
      <p className="mb-3 text-muted">
        These were proposed by the model and stopped, because the client's message does not back them
        up. They are not requirements and are left out of the brief.
      </p>
      <ul>
        {claims.map((claim, index) => (
          <li key={index} className="row">
            <p className="font-semibold">{claim.statement}</p>
            {claim.claimed_quote && (
              <p>
                Quote offered by the model:{' '}
                {/* An invented quote must not be set in the client's typeface. */}
                <span className={claim.reason_code === 'unsupported' ? 'client-words' : ''}>
                  “{claim.claimed_quote}”
                </span>
              </p>
            )}
            <p className="text-[14px] text-muted">{claim.reason_text}</p>
          </li>
        ))}
      </ul>
    </details>
  )
}
