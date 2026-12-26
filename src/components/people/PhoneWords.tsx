import type { CSSProperties, ReactNode } from 'react'
import { PHONE_PRESS_MIN_HEIGHT } from '../../lib/phonePress'

const WORDS: CSSProperties = { display: 'block', fontSize: '0.75rem', lineHeight: 1.45, fontWeight: 400, fontStyle: 'normal', color: 'var(--text-muted)', whiteSpace: 'normal', textTransform: 'none', letterSpacing: 'normal', textAlign: 'left' }
/** The fold's own line: a fingertip tall, in the colour of a press. */
const FOLD: CSSProperties = { minHeight: PHONE_PRESS_MIN_HEIGHT, boxSizing: 'border-box', padding: '0.8rem 0', cursor: 'pointer', color: 'var(--text-link)', fontWeight: 600 }

/**
 * Words a desk reads by resting the mouse on something, its `title` (punch list #520). A touch cannot hover, so a
 * phone draws them. Short words are a line under the thing they explain. Long ones stand under a fold the thumb
 * opens, named by `fold`. With `show` false nothing is drawn, so a desk keeps its hover and its screen as they were.
 */
export function PhoneWords({ show, fold, children, style }: { show: boolean; /** The fold's name. Left out, the words are a plain line. */ fold?: string; children: ReactNode; style?: CSSProperties }) {
  if (!show) return null
  if (!fold) return <span data-phone-words style={{ ...WORDS, ...style }}>{children}</span>
  return (
    <details data-phone-words style={{ ...WORDS, ...style }}>
      <summary style={FOLD}>{fold}</summary>
      <div style={{ paddingBottom: '0.4rem' }}>{children}</div>
    </details>
  )
}
