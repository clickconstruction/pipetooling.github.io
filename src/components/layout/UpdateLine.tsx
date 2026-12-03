import { useEffect, useSyncExternalStore } from 'react'
import { AppTopBanner } from './AppTopBanner'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { getUpdateLineState, markUpdateLineMounted, pressUpdateLine, subscribeUpdateLine } from '../../lib/updateLine'
import { UPDATE_PILL_PRESS, UPDATE_PILL_READY_WORDS } from '../../lib/updatePillWarn'

/**
 * *A new version is ready*, as a line above the app's bar (v2.9297, the owner's pick of 2026-12-03). It is one
 * more `AppTopBanner` in the page's flow, so it pushes the page down by its own height and covers nothing. The
 * pill it takes the place of was fixed to the foot of the screen, over whatever the page kept there.
 *
 * `Layout` mounts it after Customer Waiting and before the View-as strip. It draws what `UpdatePrompt` says
 * (`updateLine.ts`) and hands its two presses back to it: the rules of the update all stay there. Behind a window
 * the line stays where it is, unseen, and nothing moves.
 *
 * While the pill has the answer (the warning over typed words, or *Updating…*) the line keeps its room with both
 * presses dead, so the page does not jump and a double press's second half lands on nothing.
 *
 * The look is the pill's own, laid flat: the surface, the orange **Reload** under white words and a quiet
 * **Not now**. Amber above the bar already says training mode and View as, and this line is neither. The presses'
 * heights are `.updateLinePress` in `index.css`: a thumb's 44 px on a phone.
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
          {/* The press is as tall as a thumb and the fill inside it is the pill's own size, so the line stays thin. */}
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
