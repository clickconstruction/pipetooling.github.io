import type { CSSProperties } from 'react'
import type { JobStanding } from '../../lib/research/builderProfile'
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

/** A job's chip: green while it waits on a skim, amber while we look, blue once we pursue, grey when closed. */
export function StandingChip({ standing }: { standing: JobStanding }) {
  const tone: CSSProperties =
    standing.place === 'skim'
      ? { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' }
      : standing.place === 'kept'
        ? { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' }
        : standing.place === 'pursuing'
          ? { background: 'var(--bg-blue-tint)', color: 'var(--text-blue-800)' }
          : { background: 'var(--bg-200)', color: 'var(--text-700)' }
  return <span style={{ ...pill, ...tone, whiteSpace: 'normal', textAlign: 'right' }}>{standing.words}</span>
}
