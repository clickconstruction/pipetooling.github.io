import type { CSSProperties } from 'react'

/** The notice's one press: 44 px tall, as a thumb needs. A filled blue press under white words, or a quiet grey one. */
export function siteLinkPressStyle(tone: 'blue' | 'grey'): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    padding: '0 1.1rem',
    borderRadius: 8,
    fontFamily: 'inherit',
    fontSize: '0.9375rem',
    fontWeight: 700,
    textDecoration: 'none',
    cursor: 'pointer',
    ...(tone === 'blue'
      ? { border: '1px solid #2563eb', background: '#2563eb', color: 'white' }
      : { border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)' }),
  }
}
