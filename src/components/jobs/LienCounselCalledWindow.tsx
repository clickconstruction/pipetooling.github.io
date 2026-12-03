import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useToastContext } from '../../contexts/ToastContext'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { formatErrorMessage } from '../../utils/errorHandling'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { COUNSEL_CALLED_NONE, COUNSEL_CALLED_NOTE, COUNSEL_CALLED_OFFICE_ONLY, COUNSEL_CALLED_SUB, COUNSEL_CALLED_TITLE, COUNSEL_TAKE_BACK, counselCalledRow, counselTakeBackToast } from '../../lib/jobs/lienCounselCalled'
import { keepCounselCalled } from '../../lib/jobs/lienCounselCalledIo'
import type { LienFlowCounselCalled } from '../../lib/jobs/lienInPlace'

/**
 * The liens in place with a call to counsel on record (v2.9271, punch list #472 step 8's rule; the owner's word of
 * 2026-12-03: a recorded call gets a way back). It opens from **Show ›** at the end of the line under *Lien in
 * place*. Each lien has **Take the call back**, which writes the lien's `fields` without the call
 * (`keepCounselCalled(id, null)`, read fresh first). The lien is then back in To do with **Call counsel ›**.
 *
 * A press acts on one lien, and a lien that fails says its reason and leaves the others as they were. Someone who is
 * not the office reads the list and has no press. Nothing is filed here.
 */

type Props = {
  /** The called liens as the desk holds them now. */
  liens: ReadonlyArray<LienFlowCounselCalled>
  todayYmd: string
  /** True for the office, who may take a call back. */
  canTakeBack: boolean
  onClose: () => void
  /** Told after a call is taken back, so the desk reads again. */
  onChanged: () => void
  zIndex?: number
}

const line: CSSProperties = { margin: 0, fontSize: '0.8125rem', lineHeight: 1.45 }
const btn: CSSProperties = { padding: '0.4rem 0.95rem', fontSize: '0.8125rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }
const DEAD: CSSProperties = { border: '1px solid transparent', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }

export default function LienCounselCalledWindow({ liens, todayYmd, canTakeBack, onClose, onChanged, zIndex = 1200 }: Props) {
  useModalStackEntry()
  const { showToast } = useToastContext()
  const [busy, setBusy] = useState<string | null>(null)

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

  const takeBack = async (lien: LienFlowCounselCalled) => {
    if (!canTakeBack || busy) return
    setBusy(lien.affidavitId)
    try {
      await keepCounselCalled(lien.affidavitId, null)
      showToast(counselTakeBackToast(lien.jobNumber), 'success')
      onChanged()
    } catch (e) {
      showToast(`${lien.jobNumber || 'The lien'} is as it was: ${formatErrorMessage(e, 'the call was not taken back')}`, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={COUNSEL_CALLED_TITLE}
      data-testid="lien-counsel-called-window"
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget && !busy) onClose()
      }}
      style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 'var(--app-bottom-chrome, 0px)', paddingTop: 'var(--app-top-chrome, 0px)', background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex }}
    >
      <div style={{ background: 'var(--surface)', borderRadius: 10, width: 'min(520px, calc(100vw - 2rem))', maxHeight: 'calc(100dvh - 3rem - var(--app-top-chrome, 0px) - var(--app-bottom-chrome, 0px))', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr) auto', overflow: 'hidden', boxShadow: '0 12px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ padding: '0.75rem 1rem 0.65rem', borderBottom: '1px solid var(--border)' }}>
          <h2 style={{ margin: 0, fontSize: '1rem' }}>{COUNSEL_CALLED_TITLE}</h2>
          <div style={{ marginTop: 2, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{COUNSEL_CALLED_SUB}</div>
        </div>
        <div style={{ overflow: 'auto', minHeight: 0, padding: '0.5rem 1rem 0.75rem', display: 'grid', alignContent: 'start' }}>
          {liens.length === 0 ? (
            <p data-lien-counsel-called-none style={{ ...line, padding: '0.5rem 0', color: 'var(--text-muted)' }}>
              {COUNSEL_CALLED_NONE}
            </p>
          ) : (
            liens.map((lien) => {
              const row = counselCalledRow(lien, todayYmd)
              const off = busy !== null
              return (
                <div key={lien.affidavitId} data-lien-counsel-called-row={lien.affidavitId} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem 0.9rem', padding: '0.55rem 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ minWidth: 0, display: 'grid', gap: 2 }}>
                    <b style={{ fontSize: '0.8125rem' }}>{row.job}</b>
                    <span data-lien-counsel-called-say style={line}>
                      {row.say}
                    </span>
                  </div>
                  {canTakeBack ? (
                    <button type="button" data-lien-counsel-take-back={lien.affidavitId} disabled={off} onClick={() => void takeBack(lien)} style={{ ...btn, ...(off ? DEAD : null) }}>
                      {busy === lien.affidavitId ? 'Saving…' : COUNSEL_TAKE_BACK}
                    </button>
                  ) : null}
                </div>
              )
            })
          )}
          <p data-lien-counsel-called-note style={{ ...line, marginTop: '0.6rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {canTakeBack ? COUNSEL_CALLED_NOTE : COUNSEL_CALLED_OFFICE_ONLY}
          </p>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '0.6rem 1rem', borderTop: '1px solid var(--border)' }}>
          <button type="button" style={{ ...btn, ...(busy ? DEAD : null) }} disabled={busy !== null} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
