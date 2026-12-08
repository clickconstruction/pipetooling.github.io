import type { CSSProperties, ReactNode } from 'react'

const wrap: CSSProperties = { display: 'grid', justifyItems: 'center', padding: '2.5rem 1.25rem' }
const card: CSSProperties = {
  display: 'grid',
  gap: '0.5rem',
  justifyItems: 'center',
  textAlign: 'center',
  maxWidth: 420,
  padding: '1.5rem 1.25rem',
  border: '1px solid var(--border)',
  borderRadius: 10,
  background: 'var(--surface)',
  color: 'var(--text)',
}
const heading: CSSProperties = { margin: 0, fontSize: '1.05rem', fontWeight: 700 }
const line: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }

/**
 * A site's link that does not open for this reader (punch list #439): a title, two plain lines and one press. It
 * draws nothing of the site, because the reader may not read it yet, or at all. The words are `SITE_LINK_WORDS`.
 */
export function SiteLinkNotice({ words, press, testId }: { words: { title: string; body: string; tail: string }; press: ReactNode; testId: string }) {
  return (
    <div style={wrap}>
      <div role="status" style={card} data-testid={testId}>
        <h2 style={heading}>{words.title}</h2>
        <p style={line}>{words.body}</p>
        <p style={line}>{words.tail}</p>
        <div style={{ marginTop: '0.5rem' }}>{press}</div>
      </div>
    </div>
  )
}
