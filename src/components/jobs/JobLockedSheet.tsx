import type { CSSProperties, ReactNode } from 'react'

/**
 * A job that waits on a paper, drawn locked (punch list #439): the shape of a job's window as grey bars, a frosted
 * sheet over it, a lock, the job's number and how many papers unlock it, and the signing card on top.
 *
 * **Nothing of the job is behind the sheet.** The bars are a drawing with no word in them. A person who owes a paper is
 * not sent the job at all, so a real job blurred here would be the leak the papers stop. The drawing is hidden from a
 * screen reader, which reads the lock's words and the card.
 */
const bar = (width: string, height = 12): CSSProperties => ({ width, height, borderRadius: 6, background: 'var(--border)' })
const block: CSSProperties = { height: 96, borderRadius: 10, background: 'var(--border)' }

function LockGlyph() {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: 'var(--text-700)' }}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function JobLockedSheet({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <div data-testid="job-locked-sheet" style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border)', background: 'var(--surface)' }}>
      <div data-job-locked-behind aria-hidden="true" style={{ position: 'absolute', inset: 0, padding: '0.9rem', display: 'grid', gap: '0.8rem', alignContent: 'start' }}>
        <div style={{ display: 'flex', gap: '0.6rem' }}>
          <div style={bar('38%', 20)} />
          <div style={bar('16%', 20)} />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <div style={bar('18%', 26)} />
          <div style={bar('22%', 26)} />
          <div style={bar('24%', 26)} />
          <div style={bar('16%', 26)} />
        </div>
        <div style={bar('64%')} />
        <div style={bar('46%')} />
        <div style={bar('72%')} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
          <div style={block} />
          <div style={block} />
        </div>
        <div style={bar('82%')} />
        <div style={bar('54%')} />
        <div style={bar('68%')} />
        <div style={bar('40%')} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
          <div style={block} />
          <div style={block} />
        </div>
      </div>
      {/* The frosted sheet: the bars read as a job behind glass, and no line of them can be made out. */}
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'color-mix(in srgb, var(--surface) 62%, transparent)', backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)' }} />
      {/* Room under the card, so the job's shape shows behind the glass and the sheet reads as a job, not a frame. */}
      <div style={{ position: 'relative', display: 'grid', gap: '0.7rem', padding: '0.9rem 0.75rem 3.5rem' }}>
        {/* The lock's words stand on their own patch, so no bar behind them crosses a letter. */}
        <div style={{ display: 'grid', justifyItems: 'center', justifySelf: 'center', gap: '0.15rem', textAlign: 'center', padding: '0.5rem 0.9rem', borderRadius: 10, background: 'color-mix(in srgb, var(--surface) 86%, transparent)' }}>
          <LockGlyph />
          <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700, lineHeight: 1.25, color: 'var(--text-strong)' }}>{title}</h3>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-700)' }}>{line}</p>
        </div>
        {children}
      </div>
    </div>
  )
}

export default JobLockedSheet
