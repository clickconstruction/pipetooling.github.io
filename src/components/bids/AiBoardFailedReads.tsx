import { useState } from 'react'
import {
  AI_READ_OFFLINE_MESSAGE,
  aiFailedLines,
  type AiReadName,
  type AiReads,
} from '../../lib/bids/aiBoardReads'
import type { OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import OfflineRetryPanel from '../OfflineRetryPanel'

/**
 * What AI mode could not read, over the list it leaves short (punch list #517, finding 3). A lost signal offers
 * Retry and reads again by itself when the signal is back. A refusal shows its reason alone.
 */
export function AiBoardFailedReads({
  reads,
  readAgain,
}: {
  reads: AiReads
  readAgain: (read: AiReadName) => void
}) {
  // A read that fails again hands back a new failure, so a Retry is out for as long as one it was pressed on stands.
  const [tried, setTried] = useState<readonly OfflineRecoveryLastError[]>([])
  const lines = aiFailedLines(reads)
  if (!lines.length) return null
  return (
    <div className="aiUnread" data-testid="ai-board-failed-reads">
      {lines.map((line) => {
        const trying = line.failures.some((f) => tried.includes(f))
        return (
          <div key={line.key}>
            <p>
              <b>{line.words}</b> {line.effect}
            </p>
            {trying ? <p role="status">Trying again…</p> : null}
            <div hidden={trying}>
              <OfflineRetryPanel
                failure={line.failure}
                surface="ai-board"
                idempotent
                busy={trying}
                offlineMessage={AI_READ_OFFLINE_MESSAGE}
                onRetry={() => {
                  setTried(line.failures)
                  line.reads.forEach(readAgain)
                }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
