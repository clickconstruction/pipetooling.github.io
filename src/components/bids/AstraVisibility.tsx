import { useId, useRef, useState } from 'react'
import type { AstraBid } from '../../lib/bids/astraBid'
import { MUTED, TWIN_VIOLET } from './twinConsoleStyles'

const positions = ['beside', 'later', 'end'] as const
const labels = ['Bid beside me', 'Choose later', 'Show me at the end']
const hints = [
  'Check questions and counts as Astra works. Once you see the work, this bid is no longer blind.',
  'Astra can start now. Its work stays hidden until you choose Bid beside me or send your bid.',
  'Astra works in the background. See its work after you mark your bid sent.',
]

export function AstraVisibility({
  view,
  busy,
  choose,
}: {
  view: AstraBid
  busy?: boolean
  choose: (mode: string) => void
}) {
  const hint = useId()
  const dragging = useRef(false)
  const [confirm, setConfirm] = useState(false)
  const [preview, setPreview] = useState<number | null>(null)
  if (!view.visibility || view.closed) return null
  if (view.training)
    return (
      <div style={MUTED}>
        Independent practice · Astra’s work stays hidden until you send your
        bid.
      </div>
    )
  const saved = positions.indexOf(view.visibility)
  const index = preview ?? saved
  function change(i: number) {
    const next = positions[i]
    setConfirm(next === 'beside' && i !== saved)
    if (next && next !== 'beside' && i !== saved && !busy) choose(next)
  }
  return (
    <div>
      <b>When do you want to see Astra’s work?</b>
      <input
        type="range"
        aria-label="When to show Astra’s work"
        aria-describedby={hint}
        aria-valuetext={labels[index]}
        style={{
          display: 'block',
          width: '68%',
          margin: '.45rem auto 0',
          height: 24,
          accentColor: TWIN_VIOLET,
          cursor: 'pointer',
        }}
        min={0}
        max={2}
        step={1}
        value={index}
        disabled={busy}
        onPointerDown={() => {
          dragging.current = true
        }}
        onChange={(e) =>
          dragging.current
            ? setPreview(Number(e.currentTarget.value))
            : change(Number(e.currentTarget.value))
        }
        onPointerUp={(e) => {
          dragging.current = false
          setPreview(null)
          change(Number(e.currentTarget.value))
        }}
        onPointerCancel={() => {
          dragging.current = false
          setPreview(null)
        }}
        onBlur={() => {
          dragging.current = false
          setPreview(null)
        }}
      />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3,minmax(0,1fr))',
          gap: 3,
        }}
      >
        {labels.map((label, i) => (
          <button
            key={label}
            type="button"
            disabled={busy}
            aria-pressed={index === i}
            onClick={() => change(i)}
            style={{
              background: i === index ? 'var(--bg-violet-100)' : 'transparent',
              color: 'var(--text-strong)',
              padding: '6px 2px',
              borderRadius: 6,
              border: 0,
              fontFamily: 'inherit',
              fontSize: '.8rem',
              fontWeight: i === index ? 700 : 500,
              cursor: 'pointer',
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <p style={{ ...MUTED, margin: '.5rem 0 0' }} id={hint}>
        {hints[index]}
      </p>
      {confirm && saved !== 0 && (
        <div>
          <p>Show saved counts, prices and questions to the assigned estimator? This takes the bid out of blind scoring for good.</p>
          <button type="button" disabled={busy} onClick={() => { setConfirm(false); choose('beside') }}>Switch to assisted</button>
          <button type="button" disabled={busy} onClick={() => setConfirm(false)}>Keep hidden</button>
        </div>
      )}
    </div>
  )
}
