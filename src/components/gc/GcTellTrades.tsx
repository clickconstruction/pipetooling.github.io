/**
 * GC mode, the real build, the schedule's PR 13b: Tell the trades (to-dos/gc-mode/mockups/schedule-pr13.md on branch
 * spike/gc-mode). Ported from the GC mode prototype's `GcTellTrades` (`GcScheduleMoves.proto.tsx`), its words kept: each
 * company whose days a standing move changed and who is not told yet (`companiesNotTold`, call 3), its email as it will
 * go, in the language it goes in (call 9), and one press. The prototype marked them told in its reducer; here the press
 * is `tellTheTrades`, the one sender and then the record (calls 1 and 2), and the window says who was told and who was
 * not, with why.
 *
 * Since punch list #494's PR 5b the same window tells a company of a signed change order and an answered RFI
 * (`tradesToTell`): each one's email under its dates, and the title reads *Tell the trades what changed*.
 */
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { datesMessage } from '../../lib/gc/schedule/tellTrades'
import { tellChipWords, tellWords, tradesToTell, type ChangesRead, type TradeTell } from '../../lib/gc/tellChanges'
import { tradeMailLang, type TradeEmailLine } from '../../lib/gc/tradeEmail'
import type { TellTheTrades } from '../../lib/gc/tellTradesIo'
import type { GcProject, GcState } from '../../lib/gc/types'
import { Btn } from './gcUi'

/** "a, b and c" */
function andList(words: string[]): string {
  return words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

/** One email as it will go: who it is to, its subject and its lines. */
function EmailCard({ to, subject, lines, note }: { to: string; subject: string; lines: TradeEmailLine[]; note?: string }) {
  return (
    <article data-tell-email style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
      <div style={{ padding: '0.55rem 0.75rem', borderBottom: '1px solid var(--border)', fontSize: '0.82rem', display: 'grid', gap: '0.1rem', background: 'var(--bg-subtle)' }}>
        <span>
          <span style={{ color: 'var(--text-muted)' }}>To </span>
          {to}
        </span>
        <span style={{ fontSize: '0.95rem', fontWeight: 700, marginTop: '0.2rem' }}>{subject}</span>
      </div>
      <div style={{ padding: '0.7rem 0.75rem', display: 'grid', gap: '0.45rem', lineHeight: 1.45 }}>
        {lines.map((line, i) =>
          typeof line === 'string' ? (
            <div key={line}>{line}</div>
          ) : (
            <div key={line.title ?? i}>
              {line.title && <div>{line.title}</div>}
              {line.items.map((item) => (
                <div key={item}>{item}</div>
              ))}
            </div>
          ),
        )}
        {note && <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{note}</div>}
      </div>
    </article>
  )
}

/** Under a change order's email: it went when the change was sent to sign, so the press may send nothing. */
export const CHANGE_SENT_BEFORE = 'If this email went when the change was sent to sign, it is not sent again. The company is saved as told.'

export function GcTellTrades({
  state,
  project,
  changes = null,
  changesProblem = null,
  onTell,
  onClose,
}: {
  state: GcState
  project: GcProject
  /** The signed change orders and answered RFIs to tell with the dates (PR 5b). Null: the dates alone. */
  changes?: ChangesRead | null
  /** The read of the changes failed: its reason, over the companies. The dates still go. */
  changesProblem?: string | null
  /** The press: every company shown, through the one sender and then the record. Never throws. */
  onTell: (companies: TradeTell[]) => Promise<TellTheTrades>
  onClose: () => void
}) {
  const companies = useMemo(() => tradesToTell(state, project, changes), [state, project, changes])
  const words = useMemo(() => tellWords(companies), [companies])
  const [picked, setPicked] = useState<string | null>(null)
  const [telling, setTelling] = useState(false)
  const [result, setResult] = useState<TellTheTrades | null>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const company = companies.find((c) => c.partner.id === picked) ?? companies[0]
  const message = company?.dates ? datesMessage(project, company.partner, company.dates, tradeMailLang(company.partner.lang)) : null
  const to = company ? (company.partner.contact ? `${company.partner.contact}, ${company.partner.company}` : company.partner.company) : ''
  const phone = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches
  const tell = async () => {
    if (telling || companies.length === 0) return
    setTelling(true)
    try {
      setResult(await onTell(companies))
    } finally {
      setTelling(false)
    }
  }
  return createPortal(
    <div
      role="presentation"
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 1250, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: phone ? 'flex-end' : 'center', justifyContent: 'center', padding: phone ? 'var(--app-top-chrome, 0px) 0 0' : 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tell the trades"
        onClick={(e) => e.stopPropagation()}
        style={{ background: 'var(--surface)', color: 'var(--text-base)', borderRadius: phone ? '12px 12px 0 0' : 12, width: phone ? '100%' : 'min(720px, 100%)', maxHeight: 'min(92vh, 100%)', overflow: 'auto', boxShadow: '0 24px 48px rgba(0,0,0,0.22)', padding: '1rem', display: 'grid', gap: '0.75rem', fontSize: '0.9rem' }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{words.title}</h3>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{result ? 'The schedule reads again with who was told.' : `${words.notTold} ${words.how}`}</div>
        </div>
        {changesProblem && !result && (
          <div role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.85rem' }}>
            The change orders and RFIs to tell could not be read, so only moved dates are here. {changesProblem}
          </div>
        )}
        {result ? (
          <div data-tell-result style={{ display: 'grid', gap: '0.4rem' }}>
            {result.told.length > 0 && <div style={{ color: 'var(--text-green-800)' }}>Told {andList(result.told.map((t) => t.company))}.</div>}
            {result.refused.map((r) => (
              <div key={`${r.companyId}:${r.what ?? ''}`} style={{ color: 'var(--text-amber-800)' }}>
                {r.company} was not told{r.what ? ` ${r.what}` : ''}. {r.words}
              </div>
            ))}
          </div>
        ) : (
          <>
            <div role="group" aria-label="Companies to tell" style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
              {companies.map((c) => {
                const on = company?.partner.id === c.partner.id
                return (
                  <button
                    key={c.partner.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPicked(c.partner.id)}
                    style={{ border: `1px solid ${on ? 'transparent' : 'var(--border)'}`, borderRadius: 999, padding: '0.2rem 0.65rem', fontSize: '0.8rem', cursor: 'pointer', fontWeight: on ? 600 : 400, background: on ? 'var(--bg-blue-200)' : 'var(--surface)', color: on ? 'var(--text-blue-800)' : 'var(--text-muted)' }}
                  >
                    {c.partner.company} · {tellChipWords(c)}
                    {tradeMailLang(c.partner.lang) === 'es' ? ' · Español' : ''}
                  </button>
                )
              })}
            </div>
            {company && message && <EmailCard to={to} subject={message.subject} lines={message.lines} />}
            {company?.changes.map((c) => (
              <EmailCard key={c.email.key} to={to} subject={c.email.subject} lines={c.email.lines} {...(c.email.kind === 'change' ? { note: CHANGE_SENT_BEFORE } : {})} />
            ))}
          </>
        )}
        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', borderTop: '1px solid var(--border)', paddingTop: '0.7rem' }}>
          {result ? (
            <>
              <span style={{ flex: '1 1 10rem' }} />
              <Btn kind="primary" onClick={onClose}>
                Done
              </Btn>
            </>
          ) : (
            <>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem', flex: '1 1 10rem' }}>
                {words.emails}
              </span>
              <Btn kind="quiet" onClick={onClose}>
                Cancel
              </Btn>
              <Btn kind="primary" disabled={companies.length === 0 || telling} onClick={() => void tell()}>
                {telling ? 'Telling…' : companies.length === 1 ? `Tell ${companies[0]?.partner.company ?? 'them'}` : `Tell ${companies.length} companies`}
              </Btn>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
