/**
 * One sub's sheet on a phone (punch list #521). A desk's roster holds these in its Status, Open work orders,
 * Compliance and Track record columns and in the Documents row under a sub. A phone's card has no room for them, so
 * its foot press opens this sheet: the bench and the way back, the portal, the work orders, the pills, the track
 * record and the documents.
 *
 * It writes nothing itself. The bench form's draft and both saves are the tab's, so a desk and a phone run one save.
 * The acts stand here and never on the card, where a scroll could press one (the rule of punch list #516).
 *
 * The parts marked `data-pay-window` take the pay windows' phone rule (`PAY_WINDOW_PHONE_CSS`, drawn by the tab):
 * each press a fingertip tall and each typed box at 16 px. The portal's press carries its own height, so the
 * portal's window, drawn beside it, keeps its look.
 */
import type { CSSProperties, ReactNode } from 'react'
import { PhoneSheet } from '../PhoneSheet'
import { EmptyState } from '../EmptyState'
import { MoneyText } from '../Money'
import { SKY_UNDER_WORDS, WORDS_ON_SKY } from '../../lib/skyUnderWords'
import { subTrackRecordWords } from '../../lib/people/subRosterPhone'
import type { SubBenchStatus } from '../../lib/people/subBench'
import type { SubsHqRow } from '../../lib/people/subsHqRows'
import { hasComplianceBadges, SubComplianceBadges } from './SubComplianceBadges'

export type SubBenchDraft = { date: string; reason: string }

export type SubRosterPhoneSheetProps = {
  row: SubsHqRow
  status: SubBenchStatus
  todayYmd: string
  /** Who they sign in as, or that they have no login: the line under a desk row's name. */
  loginLine: string
  /** A bench or a reactivate is being saved for this sub. */
  saving: boolean
  /** The bench form's draft while it is open for this sub, else null. */
  benchDraft: SubBenchDraft | null
  onBenchDraft: (draft: SubBenchDraft | null) => void
  onBench: (draft: SubBenchDraft) => void
  onReactivate: () => void
  /** False while the payment read is out: what comes from payments is withheld, as the desk withholds it. */
  figuresKnown: boolean
  /** The portal's press, or nothing for a viewer who manages no portal. */
  portal: ReactNode
  /** The sub's documents panel, the one a desk opens under their row. */
  documents: ReactNode
  onClose: () => void
}

const DOT: Record<SubBenchStatus['tone'], string> = { green: '#22c55e', amber: '#f59e0b', gray: '#94a3b8' }

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const head: CSSProperties = { margin: '0 0 0.3rem', fontSize: '0.68rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-faint)' }
const small: CSSProperties = { fontSize: '0.8125rem', color: 'var(--text-muted)' }
const outline: CSSProperties = { fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, padding: '0.3rem 0.9rem', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', cursor: 'pointer' }
const sky = (saving: boolean): CSSProperties => ({ fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, padding: '0.3rem 0.9rem', borderRadius: 8, border: 'none', background: SKY_UNDER_WORDS, color: WORDS_ON_SKY, cursor: saving ? 'wait' : 'pointer' })
const box: CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '0.3rem 0.5rem', borderRadius: 6, border: '1px solid var(--border)', fontFamily: 'inherit', fontSize: '0.875rem', background: 'var(--surface)', color: 'var(--text-strong)' }

export function SubRosterPhoneSheet({ row, status, todayYmd, loginLine, saving, benchDraft, onBenchDraft, onBench, onReactivate, figuresKnown, portal, documents, onClose }: SubRosterPhoneSheetProps) {
  return (
    <PhoneSheet label={`${row.name}: the bench, the portal, work orders and documents`} title={row.name} dataAttrs={{ 'data-sub-roster-sheet': row.personId }} onClose={onClose}>
      <div style={{ overflowY: 'auto', padding: '0.75rem 1rem 1rem', display: 'grid', gap: 16 }}>
        <section data-pay-window data-sub-sheet-part="status">
          <h3 style={head}>Status</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span aria-hidden style={{ width: 9, height: 9, borderRadius: '50%', background: DOT[status.tone], flexShrink: 0 }} />
            <b style={{ color: 'var(--text-strong)' }}>{status.kind === 'active' ? 'Active' : `Bench since ${status.since}`}</b>
          </div>
          {status.reason ? <div style={small}>&ldquo;{status.reason}&rdquo;</div> : null}
          <div style={small}>{status.lastWorkedLine}</div>
          {status.nudge ? (
            <div data-sub-sheet-nudge style={{ marginTop: 4, display: 'inline-block', fontSize: '0.8125rem', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', borderRadius: 6, padding: '0.15rem 0.55rem' }}>{status.nudge.text}</div>
          ) : null}
          <div style={{ marginTop: 8 }}>
            {status.kind === 'bench' ? (
              <button type="button" disabled={saving} onClick={onReactivate} style={sky(saving)}>
                {saving ? 'Saving…' : 'Reactivate'}
              </button>
            ) : benchDraft ? (
              <form
                aria-label={`Put ${row.name} on the bench`}
                onSubmit={(e) => {
                  e.preventDefault()
                  onBench(benchDraft)
                }}
                style={{ display: 'grid', gap: 8, padding: '0.6rem 0.7rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-page)' }}
              >
                <label style={{ ...small, display: 'grid', gap: 3 }}>
                  Bench from
                  <input type="date" required value={benchDraft.date} max={todayYmd} onChange={(e) => onBenchDraft({ ...benchDraft, date: e.target.value })} style={box} />
                </label>
                <label style={{ ...small, display: 'grid', gap: 3 }}>
                  Why
                  <input type="text" value={benchDraft.reason} maxLength={140} placeholder="One line, optional" onChange={(e) => onBenchDraft({ ...benchDraft, reason: e.target.value })} style={box} />
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="submit" disabled={saving} style={sky(saving)}>
                    {saving ? 'Saving…' : 'Put on the bench'}
                  </button>
                  <button type="button" disabled={saving} onClick={() => onBenchDraft(null)} style={outline}>
                    Cancel
                  </button>
                </div>
                <div style={small}>They can come back any time. Their portal, sheets and balances stay put.</div>
              </form>
            ) : (
              <button type="button" disabled={saving} onClick={() => onBenchDraft({ date: todayYmd, reason: '' })} style={outline}>
                Bench…
              </button>
            )}
          </div>
        </section>

        <section data-sub-sheet-part="portal">
          <h3 style={head}>{portal ? 'Login and portal' : 'Login'}</h3>
          <div style={small}>{loginLine}</div>
          {portal ? <div style={{ marginTop: 6 }}>{portal}</div> : null}
        </section>

        <section data-sub-sheet-part="work-orders">
          <h3 style={head}>Open work orders</h3>
          {row.openCommitments.length === 0 ? (
            <EmptyState compact main="No open work orders." next={{ label: 'Jobs → Subs → Work', to: '/jobs?tab=subs&view=work' }} tail="is where one is sent." />
          ) : (
            <div style={{ display: 'grid', gap: 6 }}>
              {row.openCommitments.map((c, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, fontSize: '0.875rem' }}>
                  <span style={{ minWidth: 0 }}>
                    {c.sheetLabel ? (
                      <>
                        {c.sheetLabel}
                        <span style={{ color: 'var(--text-muted)' }}> · sheet</span>
                      </>
                    ) : (
                      (c.stepName ?? 'Step')
                    )}
                    {c.projectName ? <span style={{ color: 'var(--text-muted)' }}> @ {c.projectName}</span> : null} <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>({c.status})</span>
                  </span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontWeight: 600 }}>
                    <MoneyText text={money(c.amount)} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {hasComplianceBadges(row) ? (
          <section data-sub-sheet-part="compliance">
            <h3 style={head}>Compliance</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              <SubComplianceBadges row={row} />
            </div>
          </section>
        ) : null}

        <section data-sub-sheet-part="track-record">
          <h3 style={head}>Track record</h3>
          <div style={{ fontSize: '0.875rem', color: 'var(--text-700)' }}>
            <MoneyText text={subTrackRecordWords({ sheetCount: row.sheetCount, settledCount: row.settledCount, backchargeTotal: row.backchargeTotal, figuresKnown })} />
          </div>
        </section>

        <section data-pay-window data-sub-sheet-part="documents">
          {documents}
        </section>
      </div>
    </PhoneSheet>
  )
}

export default SubRosterPhoneSheet
