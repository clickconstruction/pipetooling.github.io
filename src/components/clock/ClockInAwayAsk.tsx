/**
 * The one question a clock in away from the job asks (punch list #504, PR 2): *You are 4 miles from the job. Where
 * are you?*, four answers, one tap. Mounted once, in the Layout. It hears each clock-in place as the clock saves it
 * (`clockInPlaceBus`), so every way of clocking in is asked the same way, and the press itself is never held.
 *
 * The rules are `lib/clock/pressAwayAsk.ts`. A read that fails asks nobody. Closing the sheet leaves a blank.
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import ResponsiveModalShell from '../ResponsiveModalShell'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { useToastContext } from '../../contexts/ToastContext'
import { formatErrorMessage } from '../../utils/errorHandling'
import { subscribeClockInPlace } from '../../lib/clock/clockInPlaceBus'
import { clockInAsk, PRESS_AWAY_ANSWERS, PRESS_AWAY_LABEL, PRESS_AWAY_WORDS, type PressAwayAnswer } from '../../lib/clock/pressAwayAsk'
import { supabasePressAwayAskIo, type PressAwayAskIo } from '../../lib/clock/pressAwayAskIo'

const question: CSSProperties = { fontSize: '1.05rem', color: 'var(--text-strong)', margin: '0 0 0.9rem' }
const answerBtn: CSSProperties = {
  display: 'block',
  width: '100%',
  minHeight: 56,
  textAlign: 'left',
  padding: '0.6rem 0.9rem',
  marginBottom: '0.5rem',
  borderRadius: 10,
  border: '1px solid var(--border-strong)',
  background: 'var(--surface)',
  color: 'var(--text-strong)',
  fontFamily: 'inherit',
  fontSize: '1rem',
  fontWeight: 700,
  cursor: 'pointer',
}
const note: CSSProperties = { fontSize: '0.875rem', color: 'var(--text-muted)', margin: '0.4rem 0 0' }

export function ClockInAwayAsk({ io: ioProp }: { io?: PressAwayAskIo }) {
  const { showToast } = useToastContext()
  const io = useMemo(() => ioProp ?? supabasePressAwayAskIo(), [ioProp])
  const [ask, setAsk] = useState<{ sessionId: string; question: string } | null>(null)
  const [saving, setSaving] = useState<PressAwayAnswer | null>(null)

  useEffect(() => {
    let live = true
    const stop = subscribeClockInPlace((place) => {
      void (async () => {
        try {
          const [facts, miles] = await Promise.all([io.loadFacts(place.sessionId), io.loadOffLotMiles()])
          const next = clockInAsk(place, facts, miles)
          if (live && next) setAsk({ sessionId: place.sessionId, question: next.question })
        } catch {
          /* nobody is asked; the clock in stands as saved */
        }
      })()
    })
    return () => {
      live = false
      stop()
    }
  }, [io])

  if (!ask) return null

  const answer = async (picked: PressAwayAnswer) => {
    if (saving) return
    setSaving(picked)
    try {
      await io.saveAnswer(ask.sessionId, picked)
      showToast(PRESS_AWAY_WORDS.saved(picked), 'success')
      setAsk(null)
    } catch (e) {
      showToast(formatErrorMessage(e, PRESS_AWAY_WORDS.failed), 'error')
    } finally {
      setSaving(null)
    }
  }

  return (
    <ResponsiveModalShell title={PRESS_AWAY_WORDS.title} onRequestClose={() => !saving && setAsk(null)}>
      <div data-testid="clock-in-away-ask">
        <p style={question} data-testid="clock-in-away-question">
          <ValueSentence text={ask.question} />
        </p>
        {PRESS_AWAY_ANSWERS.map((a) => (
          <button key={a} type="button" style={saving ? { ...answerBtn, opacity: 0.5, cursor: 'not-allowed' } : answerBtn} disabled={Boolean(saving)} onClick={() => void answer(a)} data-testid={`clock-in-away-${a}`}>
            {saving === a ? PRESS_AWAY_WORDS.saving : PRESS_AWAY_LABEL[a]}
          </button>
        ))}
        <p style={note}>{PRESS_AWAY_WORDS.note}</p>
      </div>
    </ResponsiveModalShell>
  )
}
