import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useToastContext } from '../../contexts/ToastContext'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { formatErrorMessage } from '../../utils/errorHandling'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { lienClosedWalkWords } from '../../lib/jobs/lienClosedEnd'
import type { LienFlowLien } from '../../lib/jobs/lienInPlace'
import { LAPSED_KEPT_WORDS, buildLapsedWindow, lapsedAnswerNow, lapsedAnswerToast, lapsedTakeBackToast, type LapsedAnswerKey } from '../../lib/jobs/lienLapsedAnswer'
import { keepLapsedAnswer } from '../../lib/jobs/lienLapsedAnswerIo'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

/**
 * The window a chip at *Suit day passed · lien lapsed* opens (v2.9201, punch list #472 step 7; the words and the rule
 * are `lienLapsedAnswer.ts`, the write `lienLapsedAnswerIo.ts`). It says which day passed and asks what happened:
 * *Suit was filed*, *Released*, or *Let it lapse, ask the attorney*. The answer is kept on the lien with who and when,
 * and the lien leaves the closed end. Nothing is filed, released or voided here.
 *
 * It walks the liens it was opened on, as `LienClosedWindow` walks a closed end: each saved answer drops its lien and
 * shows the next, and *Next ›* passes one over. Opened from the line under the bin it walks the answered liens, where
 * each shows the answer it keeps and **Take the answer back**. Someone who is not the office reads and cannot answer.
 */

type Props = {
  /** The liens to walk, by affidavit, in the bin's order. */
  affidavitIds: ReadonlyArray<string>
  /** The lien the window opens on. */
  startAffidavitId: string
  /** The lien as the desk holds it now, answered or not; null once it is at the closed end no more. */
  lienFor: (affidavitId: string) => LienFlowLien | null
  todayYmd: string
  /** Who answers; null for someone who only reads. */
  who: { id: string; name: string } | null
  /** `changed` true once an answer was saved or taken back. */
  onClose: (changed: boolean) => void
  /** Told after each write, so the desk reads again while the window walks on. */
  onChanged: () => void
  /** The door to the job's Lien window, where the affidavit and its papers are. */
  onOpenLien: (jobId: string) => void
  zIndex?: number
}

const head: CSSProperties = { margin: 0, fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const line: CSSProperties = { margin: 0, fontSize: '0.8125rem', lineHeight: 1.45 }
const btn: CSSProperties = { padding: '0.4rem 0.95rem', fontSize: '0.8125rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const DEAD: CSSProperties = { border: '1px solid transparent', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }
const linkDoor: CSSProperties = { border: 'none', background: 'none', padding: 0, margin: 0, fontFamily: 'inherit', fontSize: 'inherit', fontWeight: 600, color: 'var(--text-link)', cursor: 'pointer', borderRadius: 3 }

export default function LienLapsedWindow({ affidavitIds, startAffidavitId, lienFor, todayYmd, who, onClose, onChanged, onOpenLien, zIndex = 1200 }: Props) {
  useModalStackEntry()
  const { showToast } = useToastContext()
  // The liens still to walk, and the one on screen. A lien is dropped here as soon as its write lands; the desk's own read follows.
  const [left, setLeft] = useState<string[]>(() => (affidavitIds.includes(startAffidavitId) ? [...affidavitIds] : [startAffidavitId, ...affidavitIds]))
  const [at, setAt] = useState(startAffidavitId)
  const [changed, setChanged] = useState(false)
  const [busy, setBusy] = useState<LapsedAnswerKey | 'take_back' | null>(null)

  const lien = lienFor(at)
  const win = useMemo(() => (lien ? buildLapsedWindow({ jobNumber: lien.jobNumber, jobName: lien.jobName ?? '', suitYmd: lien.suitYmd, todayYmd, answer: lien.answer ?? null, canAnswer: Boolean(who) }) : null), [lien, todayYmd, who])
  const total = affidavitIds.length
  const index = Math.max(0, left.indexOf(at))

  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const changedRef = useRef(changed)
  changedRef.current = changed

  /** Show the lien after this one, or close when none is left. `drop` takes this one off the walk. */
  const move = (drop: boolean, nowChanged = changedRef.current) => {
    const rest = drop ? left.filter((id) => id !== at) : left
    if (rest.length === 0 || (!drop && rest.length === 1)) {
      closeRef.current(nowChanged)
      return
    }
    const next = drop ? rest[Math.min(index, rest.length - 1)]! : rest[(index + 1) % rest.length]!
    setLeft(rest)
    setAt(next)
  }

  // A lien that left the closed end while the window was open (someone paid, or the desk read again) is passed over.
  useEffect(() => {
    if (!win && busy == null) move(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win, busy, at])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || busy != null) return
      e.stopPropagation()
      e.preventDefault()
      closeRef.current(changedRef.current)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [busy])

  const write = async (key: LapsedAnswerKey | 'take_back') => {
    if (!lien || !who || busy != null) return
    const number = lien.jobNumber
    setBusy(key)
    try {
      await keepLapsedAnswer(lien.affidavitId, key === 'take_back' ? null : lapsedAnswerNow(key, who, new Date().toISOString()))
      showToast(key === 'take_back' ? lapsedTakeBackToast(number) : lapsedAnswerToast(number, key), 'success')
      setChanged(true)
      onChanged()
      move(true, true)
    } catch (e) {
      showToast(`${number || 'The lien'} is as it was: ${formatErrorMessage(e, 'the answer was not saved')}`, 'error')
    } finally {
      setBusy(null)
    }
  }

  const title = win?.title ?? 'The suit day has passed'
  const walk = lienClosedWalkWords(total - left.length + index, total)
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="lien-lapsed-window"
      data-lien-lapsed-lien={at}
      data-lien-lapsed-answered={lien?.answer ? 'yes' : 'no'}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget && busy == null) onClose(changed)
      }}
      style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 'var(--app-bottom-chrome, 0px)', paddingTop: 'var(--app-top-chrome, 0px)', background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex }}
    >
      <div style={{ background: 'var(--surface)', borderRadius: 10, width: 'min(560px, calc(100vw - 2rem))', maxHeight: 'calc(100dvh - 3rem - var(--app-top-chrome, 0px) - var(--app-bottom-chrome, 0px))', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr) auto', overflow: 'hidden', boxShadow: '0 12px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ padding: '0.75rem 1rem 0.65rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: '1rem' }}>{title}</h2>
            {win?.sub ? <div data-lien-lapsed-sub style={{ marginTop: 2, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{win.sub}</div> : null}
          </div>
          {walk ? (
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', paddingTop: 3 }}>
              <span data-lien-lapsed-walk>{walk}</span>
              {left.length > 1 ? (
                <>
                  {' · '}
                  <button type="button" data-lien-lapsed-next disabled={busy != null} onClick={() => move(false)} style={linkDoor}>
                    Next ›
                  </button>
                </>
              ) : null}
            </span>
          ) : null}
        </div>
        <div style={{ overflow: 'auto', minHeight: 0, padding: '0.75rem 1rem', display: 'grid', gap: '0.8rem', alignContent: 'start' }}>
          {win && lien ? (
            <>
              <section style={{ display: 'grid', gap: '0.2rem' }}>
                <h3 style={head}>What closed</h3>
                {win.closed.map((words) => (
                  <p key={words} data-lien-lapsed-what style={line}>
                    {words}
                  </p>
                ))}
                <p style={{ ...line, color: 'var(--text-muted)' }}>
                  <button
                    type="button"
                    className="lienJobDoor"
                    data-lien-lapsed-door="lien"
                    disabled={busy != null}
                    onClick={() => {
                      onClose(changed)
                      onOpenLien(lien.jobId)
                    }}
                    style={linkDoor}
                  >
                    Open the Lien window ›
                  </button>
                </p>
              </section>
              <section style={{ display: 'grid', gap: '0.2rem' }}>
                <h3 style={head}>Where that day comes from</h3>
                <p data-lien-lapsed-from style={line}>
                  {win.from.words}
                </p>
                <p style={{ ...line, color: 'var(--text-muted)' }}>{win.from.note}</p>
              </section>
              {win.kept ? (
                <section style={{ display: 'grid', gap: '0.3rem' }}>
                  <h3 style={head}>The answer on record</h3>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 10px' }}>
                    <p data-lien-lapsed-kept style={{ ...line, flex: '1 1 auto' }}>
                      <ValueSentence text={win.kept} />
                    </p>
                    {win.takeBack ? (
                      <button type="button" data-lien-lapsed-press="take_back" disabled={busy != null} onClick={() => void write('take_back')} style={{ ...btn, ...(busy != null ? DEAD : null) }}>
                        {busy === 'take_back' ? 'Saving…' : win.takeBack}
                      </button>
                    ) : null}
                  </div>
                </section>
              ) : null}
              {win.answers.length > 0 ? (
                <section style={{ display: 'grid', gap: '0.3rem' }}>
                  <h3 style={head}>{win.kept ? 'Or change the answer' : 'What happened?'}</h3>
                  <div style={{ border: '1px solid var(--border)', borderRadius: 8 }}>
                    {win.answers.map((a, i) => {
                      const off = a.kept || busy != null
                      return (
                        <div key={a.key} data-lien-lapsed-answer={a.key} style={{ display: 'grid', gap: 4, padding: '0.6rem 0.75rem', borderTop: i === 0 ? 'none' : '1px solid var(--border)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 10px' }}>
                            <span style={{ flex: '1 1 auto', fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-strong)' }}>{a.title}</span>
                            <button type="button" data-lien-lapsed-press={a.key} disabled={off} onClick={() => void write(a.key)} style={{ ...btn, ...(off ? DEAD : null) }}>
                              {busy === a.key ? 'Saving…' : a.press}
                            </button>
                          </div>
                          <p style={{ ...line, color: 'var(--text-700)' }}>{a.words}</p>
                          {a.kept ? (
                            <p data-lien-lapsed-is-kept={a.key} style={{ ...line, color: 'var(--text-muted)' }}>
                              This is the answer on record.
                            </p>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                </section>
              ) : null}
              {win.readOnly ? (
                <p data-lien-lapsed-read-only style={{ ...line, color: 'var(--text-muted)' }}>
                  {win.readOnly}
                </p>
              ) : null}
            </>
          ) : (
            <p style={{ ...line, color: 'var(--text-muted)' }}>This lien is no longer at the closed end.</p>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 1rem', borderTop: '1px solid var(--border)' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{who ? LAPSED_KEPT_WORDS : ''}</span>
          <button type="button" style={btn} disabled={busy != null} onClick={() => onClose(changed)}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
