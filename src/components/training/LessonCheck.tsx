/**
 * Check yourself (punch list #111): a lesson's four questions, one right answer each, in the course's own
 * wording. A pick answers at once: a right one says why in one line, a wrong one says why and offers Try again
 * with the options reshuffled. The lesson is done when all four are right and the page records how
 * many tries it took. A keyboard retry returns focus to the reshuffled question.
 *
 * v2.5575: each question is a labelled group with the question as a heading inside the box (a legend wrapped
 * onto the border on a phone), and every answer row and press is 44 px tall on a touch screen (`trainingOption`,
 * `trainingPress` in index.css).
 */
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { shuffleOptions, type CourseLesson, type CourseQuestion } from '../../lib/training/courseContent'
import { formatErrorMessage } from '../../utils/errorHandling'
import { BTN, inlineBold } from './trainingUi'

type QuestionState = { seed: number; pick: number | null }

function revealChoice(radio: HTMLInputElement, tip?: HTMLParagraphElement) {
  const label = radio.closest('label')
  if (!label || radio !== document.activeElement) return
  const nearest = { block: 'nearest', inline: 'nearest' } as const
  const bounds = label.getBoundingClientRect()
  if (bounds.height <= window.innerHeight) {
    if (tip && bounds.bottom - tip.getBoundingClientRect().top <= window.innerHeight) tip.scrollIntoView?.(nearest)
    label.scrollIntoView?.(nearest)
    return
  }
  // A tall answer's nearest edge can leave its radio offscreen. Allow room for the focus ring.
  const { top, bottom } = radio.getBoundingClientRect()
  if (top < 4 || bottom > window.innerHeight - 4) radio.scrollIntoView?.({ block: 'center', inline: 'nearest' })
}

function focusChoice(group: Element, key: 'Home' | 'End' | number) {
  const radios = group.querySelectorAll<HTMLInputElement>('input[type="radio"]:enabled')
  const target = radios[key === 'Home' ? 0 : key === 'End' ? radios.length - 1 : key - 1]
  if (!target) return false
  target.focus({ preventScroll: true })
  revealChoice(target)
  return true
}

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
  // Keep the hint in place through pointer down and up, even when focus leaves the question.
  const [hint, setHint] = useState<{ visit: typeof visit; question: string; seed: number } | null>(null)
  const visibleHint = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    const tip = visibleHint.current
    const radio = document.activeElement
    if (!tip || !(radio instanceof HTMLInputElement) || radio.getAttribute('aria-describedby') !== tip.id) return
    // The new hint can shift the answer after the browser has already scrolled to it.
    revealChoice(radio, tip)
  }, [hint])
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
  const retryFocus = useRef<{ check: Check; group: Element; question: QuestionState } | null>(null)
  const keyboardRetries = useRef(new WeakSet<QuestionState>())
  useLayoutEffect(() => { keyboardRetries.current = new WeakSet() }, [visit])
  useLayoutEffect(() => {
    const pending = retryFocus.current
    retryFocus.current = null
    // Removing the focused button drops focus on the body. Leave any later focus alone.
    if (pending?.check !== check || document.activeElement !== document.body) return
    if (focusChoice(pending.group, 'Home')) keyboardRetries.current.add(pending.question)
  })
  // Arrows immediately grade a choice. Number keys only move focus within this question.
  const onChoiceKey = (event: KeyboardEvent<HTMLDivElement>, question: QuestionState) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const { key, target } = event
    if (key === 'Home' || key === 'End') {
      if (keyboardRetries.current.has(question) && focusChoice(event.currentTarget, key)) event.preventDefault()
      return
    }
    if (event.repeat || !/^[1-4]$/.test(key)) return
    if (!(target instanceof HTMLInputElement) || target.type !== 'radio' || target.disabled || target !== document.activeElement) return
    if (focusChoice(event.currentTarget, Number(key))) event.preventDefault()
  }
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
  const tryAgain = (qi: number, event: MouseEvent<HTMLButtonElement>) => {
    const next = { ...check, tries: tries + 1, states: states.map((s, i) => (i === qi ? { seed: s.seed * 31 + 7, pick: null } : s)) }
    if (event.detail === 0 && document.activeElement === event.currentTarget) {
      const group = event.currentTarget.closest('[data-question]')
      const question = next.states[qi]
      if (group && question) retryFocus.current = { check: next, group, question }
    }
    update(next)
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
        const hintId = `${askId}-keys`
        const showHint = hint?.visit === visit && hint.question === q.id && hint.seed === st?.seed
        return (
          <div
            key={q.id}
            role="group"
            aria-labelledby={askId}
            data-question={q.id}
            data-state={tone ?? 'open'}
            onKeyDown={!answered && st ? (event) => onChoiceKey(event, st) : undefined}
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
            {!answered && (
              <p id={hintId} ref={showHint ? visibleHint : undefined} className="lessonChoiceHint" hidden={!showHint} style={{ margin: '0 0 0.4rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                Press 1–4 to focus a choice from top to bottom. Space answers. Arrow keys answer immediately.
              </p>
            )}
            {q.options.map((o, oi) => (
              <label key={oi} className="trainingOption" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', padding: '0.25rem 0', minHeight: 28, cursor: answered ? 'default' : 'pointer' }}>
                <input
                  type="radio"
                  name={`${lesson.key}-${q.id}`}
                  aria-describedby={answered ? undefined : hintId}
                  checked={picked === oi}
                  disabled={answered}
                  onFocus={(event) => {
                    if (!showHint && st && event.currentTarget.matches(':focus-visible')) setHint({ visit, question: q.id, seed: st.seed })
                  }}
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
                <button type="button" className="trainingPress" onClick={(event) => tryAgain(qi, event)} style={{ ...BTN, padding: '0.35rem 0.8rem', minHeight: 32 }}>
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
