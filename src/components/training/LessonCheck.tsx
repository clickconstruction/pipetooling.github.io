/**
 * Check yourself (punch list #111): a lesson's four questions, one right answer each, in the course's own
 * wording. A pick answers at once: a right one says why in one line, a wrong one says why and offers Try again
 * with the options reshuffled. The lesson is done when all four are right and the page records how
 * many tries it took. Pure state inside; the one side effect is `onPassed`.
 *
 * v2.5575: each question is a labelled group with the question as a heading inside the box (a legend wrapped
 * onto the border on a phone), and every answer row and press is 44 px tall on a touch screen (`trainingOption`,
 * `trainingPress` in index.css).
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { shuffleOptions, type CourseLesson, type CourseQuestion } from '../../lib/training/courseContent'
import { formatErrorMessage } from '../../utils/errorHandling'
import { BTN, inlineBold } from './trainingUi'

type QuestionState = { seed: number; pick: number | null }

type Check = {
  visit: { key: string; seed: number }
  states: QuestionState[]
  tries: number
  saving: symbol | null
  error: string | null
}

export function LessonCheck({ lesson, seed, alreadyPassed, onPassed }: { lesson: CourseLesson; seed: number; alreadyPassed: boolean; onPassed: (tries: number) => Promise<void> }) {
  // Keep a completed check through rail navigation until its write succeeds. A new
  // visit to a recorded lesson still starts a fresh practice round.
  const [checks, setChecks] = useState<Record<string, Check>>({})
  const inFlight = useRef(new Set<string>())
  // Back and Forward can change the lesson without changing the shuffle seed.
  const visit = useMemo(() => ({ key: lesson.key, seed }), [lesson.key, seed])
  const previous = checks[lesson.key]
  const resume = previous && (alreadyPassed
    ? previous.visit === visit
    : previous.visit.seed === seed || previous.saving || previous.error)
  // Bind the resumed answers before a confirmation (even from a prior visit)
  // can mark this lesson done. Keep the same save identity through navigation.
  useLayoutEffect(() => {
    if (!resume || previous.visit === visit) return
    setChecks((prev) => prev[lesson.key] === previous
      ? { ...prev, [lesson.key]: { ...previous, visit } }
      : prev)
  }, [lesson.key, previous, resume, visit])
  const check: Check = resume ? previous : {
    visit,
    states: lesson.questions.map((_, i) => ({ seed: seed + i, pick: null })),
    tries: 1,
    saving: null,
    error: null,
  }
  const { states, tries, saving, error } = check
  const update = (next: Check) => setChecks((prev) => ({ ...prev, [lesson.key]: next }))
  const drawn: CourseQuestion[] = lesson.questions.map((q, i) => shuffleOptions(q, states[i]!.seed))
  const rightCount = drawn.filter((q, i) => {
    const pick = states[i]!.pick
    return pick != null && q.options[pick]?.right
  }).length
  const allRight = rightCount === drawn.length
  const progress = !allRight
    ? `${rightCount} of ${drawn.length} right`
    : alreadyPassed
      ? 'All four right. This lesson is done.'
      : saving ? 'All four right. Saving lesson…' : 'All four right.'

  async function save(answered: Check) {
    // Two clicks can arrive before the saving state renders. Other lessons remain independent.
    if (inFlight.current.has(lesson.key)) return
    inFlight.current.add(lesson.key)
    const attempt = Symbol()
    update({ ...answered, visit, saving: attempt, error: null })
    function settle(error: string | null) {
      // Never replace fresh practice that has already taken this save's place.
      setChecks((prev) => {
        const current = prev[lesson.key]
        return current?.saving === attempt
          ? { ...prev, [lesson.key]: { ...current, saving: null, error } }
          : prev
      })
    }
    try {
      await onPassed(answered.tries)
      settle(null)
    } catch (e) {
      settle(formatErrorMessage(e, 'Could not record the lesson'))
    } finally {
      inFlight.current.delete(lesson.key)
    }
  }

  const pick = (qi: number, oi: number) => {
    if (states[qi]!.pick != null) return
    const answered = { ...check, states: states.map((s, i) => (i === qi ? { ...s, pick: oi } : s)) }
    if (!alreadyPassed && drawn[qi]!.options[oi]?.right && rightCount + 1 === drawn.length) void save(answered)
    else update(answered)
  }
  const tryAgain = (qi: number) => {
    update({ ...check, tries: tries + 1, states: states.map((s, i) => (i === qi ? { seed: s.seed * 31 + 7, pick: null } : s)) })
  }

  return (
    <section aria-label="Check yourself" style={{ marginTop: '1.25rem' }}>
      <h3 style={h5}>Check yourself</h3>
      {drawn.map((q, qi) => {
        const st = states[qi]
        const picked = st?.pick ?? null
        const answered = picked != null
        const right = answered && Boolean(q.options[picked]?.right)
        const tone = !answered ? null : right ? 'right' : 'wrong'
        const askId = `${lesson.key}-${q.n}-ask`
        return (
          <div
            key={q.id}
            role="group"
            aria-labelledby={askId}
            data-question={q.id}
            data-state={tone ?? 'open'}
            style={{
              margin: '0.6rem 0 0',
              padding: '0.7rem 0.85rem 0.6rem',
              border: `1px solid ${tone === 'right' ? 'var(--border-green)' : tone === 'wrong' ? 'var(--border-red)' : 'var(--border)'}`,
              borderRadius: 8,
              background: tone === 'right' ? 'var(--bg-green-tint)' : tone === 'wrong' ? 'var(--bg-red-tint)' : 'var(--surface)',
            }}
          >
            <p id={askId} style={{ fontWeight: 600, margin: '0 0 0.35rem' }}>
              {qi + 1}. {inlineBold(q.ask)}
            </p>
            {q.options.map((o, oi) => (
              <label key={oi} className="trainingOption" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', padding: '0.25rem 0', minHeight: 28, cursor: answered ? 'default' : 'pointer' }}>
                <input
                  type="radio"
                  name={`${lesson.key}-${q.id}`}
                  checked={picked === oi}
                  disabled={answered}
                  onChange={() => pick(qi, oi)}
                  style={{ margin: 0, width: 18, height: 18, flex: 'none' }}
                />
                <span>{inlineBold(o.text)}</span>
              </label>
            ))}
            {tone === 'right' && (
              <p style={{ margin: '0.4rem 0 0', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-green-800)' }}>Right. {inlineBold(q.rightWhy)}</p>
            )}
            {tone === 'wrong' && (
              <div style={{ margin: '0.4rem 0 0', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-red-700)', display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <span>Not this one. {inlineBold(q.wrongWhy)}</span>
                <button type="button" className="trainingPress" onClick={() => tryAgain(qi)} style={{ ...BTN, padding: '0.35rem 0.8rem', minHeight: 32 }}>
                  Try again
                </button>
              </div>
            )}
          </div>
        )
      })}
      <p role="status" style={{ margin: '0.9rem 0 0', fontSize: '0.875rem', color: allRight && alreadyPassed ? 'var(--text-green-800)' : 'var(--text-muted)', fontWeight: allRight ? 600 : 400 }} data-check-progress>
        {progress}
      </p>
      {error && !alreadyPassed && (
        <div role="alert" style={{ marginTop: '0.5rem', color: 'var(--text-red-700)' }}>
          <p>Lesson not saved. {error}</p>
          <button type="button" className="trainingPress" style={BTN} onClick={() => void save(check)}>Retry save</button>
        </div>
      )}
    </section>
  )
}

const h5 = { margin: '1rem 0 0.25rem', fontSize: '0.75rem', letterSpacing: '0.05em', textTransform: 'uppercase' as const, color: 'var(--text-muted)' }
