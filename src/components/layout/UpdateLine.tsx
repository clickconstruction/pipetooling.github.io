import { useEffect, useSyncExternalStore } from 'react'
import { AppTopBanner } from './AppTopBanner'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { getUpdateLineState, markUpdateLineMounted, pressUpdateLine, subscribeUpdateLine } from '../../lib/updateLine'
import { UPDATE_PILL_PRESS, UPDATE_PILL_READY_WORDS } from '../../lib/updatePillWarn'

/**
 * *A new version is ready*, as a line above the app's bar (v2.9297): one more `AppTopBanner` in the page's flow,
 * so it covers nothing. It draws what `UpdatePrompt` says (`updateLine.ts`) and hands its presses back. While the
 * pill has the answer it keeps its room with both presses dead, so the page does not jump.
 */
export function UpdateLine() {
  useEffect(() => markUpdateLineMounted(), [])
  const line = useSyncExternalStore(subscribeUpdateLine, getUpdateLineState, getUpdateLineState)
  if (line.show === 'none') return null
  const kept = line.show === 'kept'
  return (
    <AppTopBanner
      role="status"
      data-update-line={line.show}
      padY="0.125rem"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        columnGap: '0.75rem',
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        color: 'var(--text-base)',
        fontSize: '0.875rem',
        lineHeight: 1.3,
      }}
    >
      <span>{UPDATE_PILL_READY_WORDS}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
        <button
          type="button"
          className="updateLinePress"
          disabled={line.updating}
          // Dead, not `disabled`: the press keeps its focus and its place, as the pill's does.
          aria-disabled={kept || undefined}
          onClick={() => {
            if (!kept) pressUpdateLine('reload')
          }}
          style={{
            padding: '0 0.25rem',
            border: 'none',
            background: 'none',
            fontFamily: 'inherit',
            cursor: kept || line.updating ? 'default' : 'pointer',
            opacity: line.updating ? 0.7 : 1,
          }}
        >
          <span
            style={{
              padding: '0.3rem 1rem',
              borderRadius: '9999px',
              background: kept ? DEAD_PRESS_FILL : '#f97316',
              color: kept ? DEAD_PRESS_TEXT : '#ffffff',
              fontSize: '0.875rem',
              fontWeight: 600,
              lineHeight: 1.25,
              whiteSpace: 'nowrap',
            }}
          >
            {line.updating ? 'Updating…' : UPDATE_PILL_PRESS}
          </span>
        </button>
        <button
          type="button"
          className="updateLinePress"
          aria-label="Dismiss update notice until the next deploy"
          aria-disabled={kept || undefined}
          onClick={() => {
            if (!kept) pressUpdateLine('notNow')
          }}
          style={{
            padding: '0 0.5rem',
            border: 'none',
            background: 'none',
            color: 'var(--text-muted)',
            fontFamily: 'inherit',
            fontSize: '0.8125rem',
            cursor: kept ? 'default' : 'pointer',
            whiteSpace: 'nowrap',
            opacity: kept ? 0.6 : 1,
          }}
        >
          Not now
        </button>
      </span>
    </AppTopBanner>
  )
}
