/**
 * The short list of blanks the app fills, each by its plain name with where its value comes from. **Add a blank**
 * opens it to put a blank in the words, and a chip's menu opens it to pick what fills a blank (`BlankChipMenu`).
 * Which blanks it offers and what each row says: `addABlank.ts`.
 */
import { forwardRef, type CSSProperties } from 'react'
import { blankRowSays, blanksOffered } from '../../lib/contracts/addABlank'
import type { PlainBlank } from '../../lib/contracts/plainPaperBlanks'

const rowPress: CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'left',
  padding: '0.4rem 0.6rem',
  border: '1px dashed var(--border-strong)',
  borderRadius: 6,
  background: 'var(--surface)',
  color: 'var(--text-700)',
  fontFamily: 'inherit',
  cursor: 'pointer',
}

export const BlankPickList = forwardRef<
  HTMLDivElement,
  { id: string; /** The list's name, for a screen reader. */ name: string; /** The line over the list. */ lead: string; /** A blank left out: the one a chip already is. */ skipKey?: string; onPick: (blank: PlainBlank) => void }
>(function BlankPickList({ id, name, lead, skipKey, onPick }, ref) {
  return (
    <div ref={ref} id={id} role="group" aria-label={name} style={{ marginTop: '0.4rem', border: '1px solid var(--border)', borderRadius: 6, padding: '0.5rem 0.6rem', background: 'var(--bg-subtle)' }}>
      <p style={{ margin: '0 0 0.45rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{lead}</p>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(14rem, 1fr))', gap: '0.4rem' }}>
        {blanksOffered()
          .filter((blank) => blank.key !== skipKey)
          .map((blank) => (
            <li key={blank.key}>
              <button type="button" data-blank-key={blank.key} aria-label={blank.label} aria-describedby={`${id}-${blank.key}`} onClick={() => onPick(blank)} style={rowPress}>
                <span style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-strong)' }}>{blank.label}</span>
                <span id={`${id}-${blank.key}`} style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  {blankRowSays(blank)}
                </span>
              </button>
            </li>
          ))}
      </ul>
    </div>
  )
})

export default BlankPickList
