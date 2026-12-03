import type { CSSProperties } from 'react'
import { BUILDER_OURS_WORDS } from '../../lib/research/builderShare'
import { BUILDER_SHOWING_WORDS } from '../../lib/research/permitBuilders'
import type { BuilderMarkValue } from '../../lib/research/permitResearch'

/** The small pills a builder wears on the Builders list and on its profile: our mark, and ours or not ours yet. */
const pill: CSSProperties = { display: 'inline-block', borderRadius: 999, padding: '1px 8px', fontSize: '0.72rem', fontWeight: 600, whiteSpace: 'nowrap' }

export function MarkPill({ mark }: { mark: BuilderMarkValue | null }) {
  if (mark === 'good') return <span style={{ ...pill, background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }}>Good</span>
  if (mark === 'avoid') return <span style={{ ...pill, background: 'var(--bg-red-tint)', color: 'var(--text-red-700)' }}>Avoid</span>
  return <span style={{ ...pill, background: 'var(--bg-200)', color: 'var(--text-700)' }}>{BUILDER_SHOWING_WORDS.unmarked}</span>
}

/** Ours, or not ours yet. */
export function OursPill({ ours }: { ours: boolean }) {
  return ours ? <span style={{ ...pill, background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }}>{BUILDER_OURS_WORDS.ours}</span> : <span style={{ ...pill, background: 'var(--bg-200)', color: 'var(--text-700)' }}>{BUILDER_OURS_WORDS.not_ours}</span>
}
