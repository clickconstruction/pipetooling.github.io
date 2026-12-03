import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useToastContext } from '../../contexts/ToastContext'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { formatErrorMessage } from '../../utils/errorHandling'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { buildCounselWindow, counselCalledNow, counselCalledToast, counselDayProblem } from '../../lib/jobs/lienCounselCalled'
import { keepCounselCalled } from '../../lib/jobs/lienCounselCalledIo'
import type { LienFlowCounsel } from '../../lib/jobs/lienInPlace'

/**
 * The window **Call counsel ›** opens from a To do row (v2.9207, punch list #472 step 8; the words and the rule are
 * `lienCounselCalled.ts`, the write `lienCounselCalledIo.ts`). It says the lien's suit day and how far off it is, and
 * takes the day counsel was called, today unless another is picked. The press keeps that day on the lien with who
 * pressed. The row then leaves To do. Nothing is filed here.
 *
 * Someone who is not the office reads and has no press. A lien that left the list while the window was open (someone
 * paid, or another person recorded the call) says so.
 */

type Props = {
  /** The lien as the desk holds it now; null once counsel is no longer due on it. */
  lien: LienFlowCounsel | null
  todayYmd: string
  /** Who records the call; null for someone who only reads. */
  who: { id: string; name: string } | null
  onClose: () => void
  /** Told after the call is kept, so the desk reads again. */
  onChanged: () => void
  zIndex?: number
}

const head: CSSProperties = { margin: 0, fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-muted)' }
const line: CSSProperties = { margin: 0, fontSize: '0.8125rem', lineHeight: 1.45 }
const btn: CSSProperties = { padding: '0.4rem 0.95rem', fontSize: '0.8125rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const FILLED: CSSProperties = { ...btn, border: '1px solid transparent', background: '#2563eb', color: '#ffffff' }
const DEAD: CSSProperties = { border: '1px solid transparent', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }

export default function LienCounselWindow({ lien, todayYmd, who, onClose, onChanged, zIndex = 1200 }: Props) {
  useModalStackEntry()
  const { showToast } = useToastContext()
  const [day, setDay] = useState(todayYmd)
  const [busy, setBusy] = useState(false)
  const win = useMemo(() => (lien ? buildCounselWindow({ jobNumber: lien.jobNumber, jobName: lien.jobName, suitYmd: lien.suitYmd, daysLeft: lien.daysLeft, todayYmd }) : null), [lien, todayYmd])
  const problem = counselDayProblem(day, todayYmd)

  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || busy) return
      e.stopPropagation()
      e.preventDefault()
      closeRef.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [busy])

  const record = async () => {
    if (!lien || !who || busy || problem) return
    setBusy(true)
    try {
      await keepCounselCalled(lien.affidavitId, counselCalledNow(day, who, new Date().toISOString()))
      showToast(counselCalledToast(lien.jobNumber, day, todayYmd), 'success')
      onChanged()
      onClose()
    } catch (e) {
      showToast(`${lien.jobNumber || 'The lien'} is as it was: ${formatErrorMessage(e, 'the call was not recorded')}`, 'error')
      setBusy(false)
    }
  }

  const title = win?.title ?? 'Call counsel'
  const off = busy || Boolean(problem)
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="lien-counsel-window"
      data-lien-counsel-lien={lien?.affidavitId ?? ''}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget && !busy) onClose()
      }}
      style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 'var(--app-bottom-chrome, 0px)', paddingTop: 'var(--app-top-chrome, 0px)', background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex }}
    >
      <div style={{ background: 'var(--surface)', borderRadius: 10, width: 'min(520px, calc(100vw - 2rem))', maxHeight: 'calc(100dvh - 3rem - var(--app-top-chrome, 0px) - var(--app-bottom-chrome, 0px))', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr) auto', overflow: 'hidden', boxShadow: '0 12px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ padding: '0.75rem 1rem 0.65rem', borderBottom: '1px solid var(--border)' }}>
          <h2 style={{ margin: 0, fontSize: '1rem' }}>{title}</h2>
          {win?.sub ? <div data-lien-counsel-sub style={{ marginTop: 2, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{win.sub}</div> : null}
        </div>
        <div style={{ overflow: 'auto', minHeight: 0, padding: '0.75rem 1rem', display: 'grid', gap: '0.8rem', alignContent: 'start' }}>
          {win ? (
            <>
              <section style={{ display: 'grid', gap: '0.2rem' }}>
                <h3 style={head}>Why now</h3>
                {win.lines.map((words) => (
                  <p key={words} data-lien-counsel-line style={line}>
                    {words}
                  </p>
                ))}
                <p style={{ ...line, color: 'var(--text-muted)' }}>{win.note}</p>
              </section>
              {who ? (
                <label style={{ display: 'grid', gap: '0.3rem', justifyItems: 'start' }}>
                  <span style={head}>{win.dayLabel}</span>
                  <input
                    type="date"
                    data-lien-counsel-day
                    value={day}
                    max={todayYmd}
                    disabled={busy}
                    onChange={(e) => setDay(e.target.value)}
                    style={{ padding: '0.45rem 0.6rem', fontFamily: 'inherit', fontSize: '0.8125rem', border: '1px solid var(--border-strong)', borderRadius: 7, background: 'var(--surface)', color: 'var(--text)' }}
                  />
                  {problem ? (
                    <span data-lien-counsel-problem style={{ ...line, color: 'var(--text-amber-800)' }}>
                      {problem}
                    </span>
                  ) : null}
                </label>
              ) : (
                <p data-lien-counsel-read-only style={{ ...line, color: 'var(--text-muted)' }}>
                  The office records the call to counsel.
                </p>
              )}
            </>
          ) : (
            <p data-lien-counsel-gone style={{ ...line, color: 'var(--text-muted)' }}>
              Counsel is no longer due on this lien. It was paid, or someone recorded the call.
            </p>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 1rem', borderTop: '1px solid var(--border)' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{win && who ? win.kept : ''}</span>
          <span style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={btn} disabled={busy} onClick={onClose}>
              Close
            </button>
            {win && who ? (
              <button type="button" data-lien-counsel-press disabled={off} onClick={() => void record()} style={{ ...FILLED, ...(off ? DEAD : null) }}>
                {busy ? 'Saving…' : win.press}
              </button>
            ) : null}
          </span>
        </div>
      </div>
    </div>
  )
}
