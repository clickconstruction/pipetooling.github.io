/**
 * A GC's margin report (punch list #485, step 3): the page as it prints. The bottom line first, then how it is
 * reached, the jobs, the unpaid jobs, bidding, and what the figures leave out. Every job is on a second sheet.
 * It only draws: every figure is the kernel's (`buildGcMarginReport`) and every sentence is too.
 *
 * The bar at the top picks the company, the day jobs count from and the margin aimed for. It does not print.
 * The sheets are a light surface on a screen in either theme, as a paper is.
 */
import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../EmptyState'
import { Money, MoneyText } from '../Money'
import { ChangeableValue, ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import {
  NO_MARGIN_WITHOUT_WORDS,
  aimShortWords,
  crewPayGapWords,
  hoursWords,
  jobsWords,
  leftOutPullWords,
  marginBeforeCrewWords,
  marginLeadWords,
  marginNotCountedWords,
  outcomeWords,
  pctWords,
  standingWords,
  startedByWords,
  trimPct,
  unpaidRowWords,
  type GcMarginReport,
  type MarginColumn,
  type MarginLedgerLine,
  type MarginTotals,
} from '../../lib/gcMargin/gcMarginReport'

export type GcMarginReportViewProps = {
  companyId: string
  companyName: string
  report: GcMarginReport
  /** A day the way the page says days: Apr 6, 2026. */
  day: (ymd: string) => string
  /** The day the page was read, said the same way. */
  readOn: string
  /** The companies the bar offers. Null while they are read, or when they would not read: the bar then names this one alone. */
  companies: ReadonlyArray<{ id: string; name: string }> | null
  onCompany: (id: string) => void
  /** '' counts every job. */
  onFrom: (ymd: string) => void
  onAim: (pct: number) => void
  onPrint: () => void
  /** False when the reader's account does not read pay: the page says why our crew's wages are not on it. */
  payAccess?: boolean
}

export const GC_MARGIN_PRINT_CSS = `
@page { size: letter; margin: 0.5in; }
.gmr-root { min-height: 100vh; background: var(--bg-page); color: var(--text-strong); font-size: 13px; line-height: 1.35; }
.gmr-bar { position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap; gap: 8px 22px; align-items: flex-end; padding: 10px 16px; background: var(--surface); border-bottom: 1px solid var(--border); }
.gmr-field { display: grid; gap: 2px; font-size: 12px; color: var(--text-muted); }
.gmr-field > span:last-child { font-size: 14px; color: var(--text-strong); }
.gmr-sheet { margin: 20px auto; padding: 0.45in 0.5in; width: 8.5in; max-width: calc(100% - 24px); background: var(--surface); box-shadow: 0 1px 6px rgba(0,0,0,.15); }
.gmr-sheet h1 { font-size: 25px; margin: 0; letter-spacing: -0.01em; }
.gmr-sheet h2 { font-size: 11.5px; text-transform: uppercase; letter-spacing: .07em; color: var(--text-muted); margin: 14px 0 4px; padding-bottom: 2px; border-bottom: 1px solid var(--border); }
.gmr-sub { color: var(--text-muted); margin: 2px 0 10px; }
.gmr-lead { font-size: 16px; line-height: 1.3; font-weight: 600; margin: 0 0 9px; }
.gmr-tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.gmr-tile { border: 1px solid var(--border); border-radius: 6px; padding: 7px 10px; }
.gmr-tile.main { border-color: var(--text-red-700); background: var(--bg-red-tint); }
.gmr-tile .label { font-size: 11.5px; color: var(--text-muted); }
.gmr-tile .big { font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.15; }
.gmr-tile.main .big { color: var(--text-red-700); }
.gmr-tile.main.met { border-color: var(--border-strong); background: var(--surface); }
.gmr-tile.main.met .big { color: var(--text-strong); }
.gmr-tile .note { font-size: 11.5px; color: var(--text-700); }
.gmr-sheet table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.gmr-sheet th, .gmr-sheet td { padding: 3px 6px; text-align: left; vertical-align: top; }
.gmr-sheet th { font-size: 11.5px; color: var(--text-muted); font-weight: 600; border-bottom: 1px solid var(--border); }
.gmr-sheet td { border-bottom: 1px solid var(--border); }
.gmr-sheet .num { text-align: right; white-space: nowrap; }
.gmr-sheet tr.total td { font-weight: 700; border-top: 1.5px solid var(--text-strong); border-bottom: none; }
.gmr-sheet tr.key td { font-weight: 700; border-bottom: none; }
.gmr-sheet tr.soft td { color: var(--text-muted); border-bottom: none; }
.gmr-sheet tr.grp td { font-weight: 700; background: var(--bg-subtle); }
.gmr-neg { color: var(--text-red-700); }
.gmr-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
.gmr-small { font-size: 11.5px; color: var(--text-700); margin: 5px 0 0; }
.gmr-out { margin: 0; padding-left: 16px; columns: 2; column-gap: 22px; font-size: 12px; }
.gmr-out li { break-inside: avoid; margin: 0 0 3px; }
.gmr-foot { margin-top: 10px; padding-top: 5px; border-top: 1px solid var(--border); font-size: 11px; color: var(--text-muted); }
.gmr-scroll { overflow-x: auto; }
.gmr-ledger { font-size: 11px; }
.gmr-ledger th { font-size: 10.5px; }
.gmr-sheet .gmr-ledger th, .gmr-sheet .gmr-ledger td { padding: 3px 4px; }
.gmr-ledger td:first-child { white-space: nowrap; }
.gmr-by { font-size: 10.5px; color: var(--text-muted); }
@media screen and (max-width: 880px) { .gmr-tiles, .gmr-cols { grid-template-columns: 1fr; } .gmr-out { columns: 1; } .gmr-sheet { padding: 16px; margin: 12px auto; } }
@media print {
  .gmr-root { background: var(--surface); min-height: 0; }
  .gmr-bar { display: none; }
  .gmr-sheet { margin: 0; padding: 0; width: auto; max-width: none; box-shadow: none; }
  .gmr-sheet + .gmr-sheet { break-before: page; }
  .gmr-bidding { break-inside: avoid; }
  .gmr-scroll { overflow: visible; }
}
`

const printPress: CSSProperties = { fontFamily: 'inherit', fontSize: 14, fontWeight: 600, padding: '7px 14px', border: 0, borderRadius: 6, background: '#2563eb', color: '#ffffff', cursor: 'pointer' }

function Pct({ pct }: { pct: number | null }) {
  return <>{pct == null ? '—' : pctWords(pct)}</>
}

function Less({ amount }: { amount: number }) {
  return amount > 0 ? (
    <span className="gmr-neg">
      <Money amount={-amount} />
    </span>
  ) : (
    <Money amount={0} />
  )
}

/** What is left of a figure once another is taken off, to the cent. */
const less = (a: number, b: number): number => Math.round((a - b) * 100) / 100

/** A job's crew in the ledger: the wages, with the clocked hours under them, then what is left after them. */
function CrewCells({ hours, wages, left }: { hours: number; wages: number; left: number }) {
  const after = less(left, wages)
  return (
    <>
      <td className="num">
        <Money amount={wages} />
        <div className="gmr-by">{hoursWords(hours)} h</div>
      </td>
      <td className="num"><span className={after < 0 ? 'gmr-neg' : undefined}><Money amount={after} /></span></td>
    </>
  )
}

function TotalsCells({ t, crew }: { t: MarginTotals; crew: boolean }) {
  return (
    <>
      <td className="num"><Money amount={t.price} /></td>
      <td className="num"><Money amount={t.subLabor} /></td>
      <td className="num"><Money amount={t.parts} /></td>
      <td className="num"><Money amount={t.left} /></td>
      {crew ? <CrewCells hours={t.crewHours} wages={t.crewWages} left={t.left} /> : null}
      <td className="num"><Money amount={t.paid} /></td>
      <td className="num"><Money amount={t.unpaid} /></td>
    </>
  )
}

function LedgerRows({ title, lines, totals, day, crew }: { title: string; lines: ReadonlyArray<MarginLedgerLine>; totals: MarginTotals; day: (ymd: string) => string; crew: boolean }) {
  if (lines.length === 0) return null
  return (
    <>
      <tr className="grp">
        <td colSpan={crew ? 11 : 10}>
          {title}, {jobsWords(lines.length)}
        </td>
      </tr>
      {lines.map((l) => (
        <tr key={l.id} data-testid={`gmr-job-${l.id}`}>
          <td title={l.name ?? undefined}>{l.number}</td>
          <td style={{ whiteSpace: 'nowrap' }} title={l.started ? startedByWords(l.started.by) : undefined}>
            {l.started ? day(l.started.on) : '—'}
            {l.started && l.started.by !== 'clock' ? <div className="gmr-by">{l.started.by === 'bill' ? 'first bill' : 'day added'}</div> : null}
          </td>
          <td className="num"><Money amount={l.price} /></td>
          <td className="num"><Money amount={l.subLabor} /></td>
          <td className="num"><Money amount={l.parts} /></td>
          <td className="num"><span className={l.left < 0 ? 'gmr-neg' : undefined}><Money amount={l.left} /></span></td>
          {crew ? <CrewCells hours={l.crewHours ?? 0} wages={l.crewWages ?? 0} left={l.left} /> : null}
          <td className="num"><Money amount={l.paid} /></td>
          <td className="num"><span className={l.unpaid > 0 ? 'gmr-neg' : undefined}><Money amount={l.unpaid} /></span></td>
          {/* The bill's day is the column beside this one, so the words do not say it again. With our crew's two
              columns on the sheet that column gives way, and the words carry the day. */}
          {crew ? null : <td style={{ whiteSpace: 'nowrap' }}>{l.openBillOn ? day(l.openBillOn) : ''}</td>}
          <td>{standingWords(crew ? l : { ...l, openBillOn: null }, day)}</td>
        </tr>
      ))}
      <tr className="soft">
        <td>{jobsWords(totals.jobs)}</td>
        <td />
        <TotalsCells t={totals} crew={crew} />
        {crew ? null : <td />}
        <td />
      </tr>
    </>
  )
}

export function GcMarginReportView({ companyId, companyName, report, day, readOn, companies, onCompany, onFrom, onAim, onPrint, payAccess = true }: GcMarginReportViewProps) {
  const r = report
  const crew = r.crew
  const beforeCrew = marginBeforeCrewWords(r)
  const aim = `${trimPct(r.aimPct)}%`
  const fromWords = r.fromYmd ? day(r.fromYmd) : 'the start'
  const choices = companies && companies.length > 0 ? (companies.some((c) => c.id === companyId) ? companies : [{ id: companyId, name: companyName }, ...companies]) : null
  const counted = r.all.jobs
  const hasMargin = r.atCost.marginPct != null
  const met = (c: MarginColumn) => c.marginPct != null && c.marginPct >= r.aimPct
  const footer = <div className="gmr-foot">Read from the app’s own records on {readOn}. It is not checked against the bank or the books.</div>

  return (
    <div className="gmr-root" data-theme="light" data-testid="gc-margin-report">
      <style>{GC_MARGIN_PRINT_CSS}</style>
      <div className="gmr-bar">
        <Link to={`/customers/${companyId}`} style={{ fontSize: 13, color: 'var(--text-link)', textDecoration: 'none', alignSelf: 'center' }}>
          ← {companyName}
        </Link>
        <div className="gmr-field">
          <span>General contractor</span>
          <span>
            {choices ? (
              <ChangeableValue text={companyName} label="the general contractor" type="choice" value={companyId} choices={choices.map((c) => ({ value: c.id, label: c.name }))} onKeep={(v) => onCompany(v)} />
            ) : (
              <WorkedOutValue>{companyName}</WorkedOutValue>
            )}
          </span>
        </div>
        <div className="gmr-field">
          <span>Count jobs started on or after</span>
          <span>
            <ChangeableValue text={r.fromYmd ? day(r.fromYmd) : 'Every job'} label="the day jobs count from" type="date" value={r.fromYmd ?? ''} canClear hint="Empty counts every job." onKeep={(v) => onFrom(v)} />
          </span>
        </div>
        <div className="gmr-field">
          <span>Margin we aim for</span>
          <span>
            <ChangeableValue text={aim} label="the margin we aim for, in percent" type="number" value={trimPct(r.aimPct)} min="0" max="100" onKeep={(v) => onAim(Number(v))} />
          </span>
        </div>
        <button type="button" style={{ ...printPress, marginLeft: 'auto' }} onClick={onPrint} data-testid="gmr-print">
          Print this report
        </button>
      </div>

      {counted === 0 ? (
        <div className="gmr-sheet" data-testid="gmr-empty">
          <h1>{companyName}: our margin on their work</h1>
          <div style={{ marginTop: 14 }}>
            {r.before > 0 ? (
              <EmptyState main={`Nothing of theirs started on or after ${fromWords}. ${jobsWords(r.before)} started before it.`} next={{ label: 'Count every job', onPress: () => onFrom('') }} />
            ) : (
              <EmptyState {...emptyWordsWithPress(emptyWords({ kind: 'data', noun: 'jobs for this company', page: { label: 'Jobs', tail: 'is where a job is added.' } }), { to: '/jobs' })} />
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="gmr-sheet" data-testid="gmr-summary">
            <h1>{companyName}: our margin on their work</h1>
            <p className="gmr-sub">
              {r.fromYmd ? (
                <>
                  All <WorkedOutValue>{counted}</WorkedOutValue> {counted === 1 ? 'job' : 'jobs'} started on or after <WorkedOutValue>{fromWords}</WorkedOutValue>.
                </>
              ) : (
                <>
                  All <WorkedOutValue>{counted}</WorkedOutValue> of their {counted === 1 ? 'job' : 'jobs'}.
                </>
              )}
              {r.before > 0 ? <> {jobsWords(r.before)} started before it and {r.before === 1 ? 'is' : 'are'} left off.</> : null} Read from the app on {readOn}.
            </p>

            <p className="gmr-lead" data-testid="gmr-lead">
              <ValueSentence text={marginLeadWords(r)} />
            </p>
            {beforeCrew ? (
              <p className="gmr-small" style={{ margin: '-4px 0 9px' }} data-testid="gmr-before-crew">
                <ValueSentence text={beforeCrew} />
              </p>
            ) : null}

            {hasMargin ? (
              <>
                <div className="gmr-tiles">
                  <div className={`gmr-tile main${met(r.atCost) ? ' met' : ''}`}>
                    <div className="label">Margin, unpaid jobs counted at our cost</div>
                    <div className="big" data-testid="gmr-at-cost"><Pct pct={r.atCost.marginPct} /></div>
                    <div className="note"><Money amount={r.atCost.left} /> left of <Money amount={r.all.price} /> billed</div>
                    {crew ? <div className="note">Before crew wages: <WorkedOutValue><Pct pct={crew.before.atCost.marginPct} /></WorkedOutValue></div> : null}
                  </div>
                  <div className={`gmr-tile main${met(r.inFull) ? ' met' : ''}`}>
                    <div className="label">Margin, unpaid money counted in full</div>
                    <div className="big" data-testid="gmr-in-full"><Pct pct={r.inFull.marginPct} /></div>
                    <div className="note"><Money amount={r.inFull.left} /> left of <Money amount={r.all.price} /> billed</div>
                    {crew ? <div className="note">Before crew wages: <WorkedOutValue><Pct pct={crew.before.inFull.marginPct} /></WorkedOutValue></div> : null}
                  </div>
                  <div className="gmr-tile">
                    <div className="label">A {aim} margin would leave</div>
                    <div className="big"><Money amount={r.aimLeaves} /></div>
                    <div className="note"><ValueSentence text={aimShortWords(r)} values={{ money: (t) => <b><MoneyText text={t} /></b> }} /></div>
                  </div>
                </div>
                <p className="gmr-small">
                  {crew ? (
                    <>
                      Both figures count our own crew’s wages on the jobs: <WorkedOutValue>{hoursWords(crew.hours)}</WorkedOutValue> clocked hours, <b><Money amount={crew.wages} /></b> at the pay of the day.{' '}
                    </>
                  ) : null}
                  {marginNotCountedWords(r)}
                  {r.bidding?.countedIsEstimate ? ' The bidding line is an estimate, and is marked.' : ''}
                </p>

                <h2>How we get there</h2>
                <div className="gmr-scroll">
                  <table>
                    <tbody>
                      <tr>
                        <th />
                        <th className="num">Unpaid jobs counted at our cost</th>
                        <th className="num">Unpaid money counted in full</th>
                      </tr>
                      <tr>
                        <td>Profit the app shows on the {jobsWords(counted)}, a <Pct pct={r.appMarginPct} /> margin</td>
                        <td className="num"><Money amount={r.all.left} /></td>
                        <td className="num"><Money amount={r.all.left} /></td>
                      </tr>
                      {crew ? (
                        <tr data-testid="gmr-crew-row">
                          <td>
                            Our crew’s wages on the {jobsWords(counted)}, <WorkedOutValue>{hoursWords(crew.hours)}</WorkedOutValue> clocked hours at the pay of the day
                          </td>
                          <td className="num"><Less amount={crew.wages} /></td>
                          <td className="num"><Less amount={crew.wages} /></td>
                        </tr>
                      ) : null}
                      <tr>
                        <td>{unpaidRowWords(r)}</td>
                        <td className="num"><Less amount={r.atCost.lessUnpaid} /></td>
                        <td className="num"><Less amount={r.inFull.lessUnpaid} /></td>
                      </tr>
                      {r.bidding && r.bidding.bids > 0 ? (
                        <tr data-testid="gmr-bidding-row">
                          <td>
                            Bidding all {r.bidding.bids} of their bids{r.bidding.countedIsEstimate ? ', an estimate' : ''}
                          </td>
                          <td className="num"><Less amount={r.bidding.counted} /></td>
                          <td className="num"><Less amount={r.bidding.counted} /></td>
                        </tr>
                      ) : null}
                      <tr className="total">
                        <td>What is left</td>
                        <td className="num"><Money amount={r.atCost.left} /></td>
                        <td className="num"><Money amount={r.inFull.left} /></td>
                      </tr>
                      <tr className="key">
                        <td>Margin on <Money amount={r.all.price} /> billed</td>
                        <td className={`num${met(r.atCost) ? '' : ' gmr-neg'}`}><Pct pct={r.atCost.marginPct} /></td>
                        <td className={`num${met(r.inFull) ? '' : ' gmr-neg'}`}><Pct pct={r.inFull.marginPct} /></td>
                      </tr>
                      <tr className="soft">
                        <td>Short of a {aim} margin by</td>
                        <td className="num"><Money amount={r.atCost.short} /></td>
                        <td className="num"><Money amount={r.inFull.short} /></td>
                      </tr>
                      {crew ? (
                        <tr className="soft" data-testid="gmr-before-crew-row">
                          <td>Before crew wages were counted, the old figure</td>
                          <td className="num"><Money amount={crew.before.atCost.left} /> · <Pct pct={crew.before.atCost.marginPct} /></td>
                          <td className="num"><Money amount={crew.before.inFull.left} /> · <Pct pct={crew.before.inFull.marginPct} /></td>
                        </tr>
                      ) : null}
                      {r.measuredOnly ? (
                        <tr className="soft">
                          <td>Counting only the <Money amount={r.measuredOnly.wages} /> of bidding wages the app can show</td>
                          <td className="num"><Money amount={r.measuredOnly.atCost.left} /> · <Pct pct={r.measuredOnly.atCost.marginPct} /></td>
                          <td className="num"><Money amount={r.measuredOnly.inFull.left} /> · <Pct pct={r.measuredOnly.inFull.marginPct} /></td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}

            <div className="gmr-cols">
              <div>
                <h2>Their {jobsWords(counted)}</h2>
                <table>
                  <tbody>
                    <tr><td>Billed</td><td className="num"><Money amount={r.all.price} /></td></tr>
                    <tr><td>Cost, sub labor and parts</td><td className="num"><Money amount={r.all.cost} /></td></tr>
                    {crew ? (
                      <>
                        <tr className="total"><td>Profit the app shows · <Pct pct={r.appMarginPct} /></td><td className="num"><Money amount={r.all.left} /></td></tr>
                        <tr><td>Our crew’s wages, <WorkedOutValue>{hoursWords(crew.hours)}</WorkedOutValue> hours</td><td className="num"><Less amount={crew.wages} /></td></tr>
                        <tr className="total"><td>Profit after crew wages · <Pct pct={crew.marginPct} /></td><td className="num"><Money amount={crew.left} /></td></tr>
                      </>
                    ) : (
                      <tr className="total"><td>Profit</td><td className="num"><Money amount={r.all.left} /></td></tr>
                    )}
                    <tr className="soft"><td>Paid so far</td><td className="num"><Money amount={r.all.paid} /></td></tr>
                    <tr className="soft"><td>Unpaid</td><td className="num"><Money amount={r.all.unpaid} /></td></tr>
                  </tbody>
                </table>
                <p className="gmr-small">
                  {jobsWords(r.customer.totals.jobs)} {r.customer.totals.jobs === 1 ? 'has' : 'have'} this company as the customer. {jobsWords(r.gcOnly.totals.jobs)} {r.gcOnly.totals.jobs === 1 ? 'names' : 'name'} it as the GC only.
                </p>
              </div>
              <div>
                <h2>Unpaid jobs</h2>
                {r.unpaid.lines.length === 0 ? (
                  <div style={{ marginTop: 8 }} data-testid="gmr-nothing-unpaid">
                    {/* Empty is the good state here: every job that counts is paid. */}
                    <EmptyState main={emptyWords({ kind: 'waiting', who: 'a payment from this company' }).main} compact />
                  </div>
                ) : (
                  <table>
                    <tbody>
                      <tr><th>Job</th><th className="num">Unpaid</th><th className="num">Our cost</th><th>Where it stands</th></tr>
                      {r.unpaid.lines.map((l) => (
                        <tr key={l.id}>
                          <td title={l.name ?? undefined}>{l.number}</td>
                          <td className="num"><Money amount={l.unpaid} /></td>
                          <td className="num"><Money amount={l.ourCost} /></td>
                          <td>{standingWords(l, day)}</td>
                        </tr>
                      ))}
                      <tr className="total"><td>Total</td><td className="num"><Money amount={r.unpaid.unpaid} /></td><td className="num"><Money amount={r.unpaid.ourCost} /></td><td /></tr>
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {crew ? (
              <div data-testid="gmr-crew">
                <h2>Our crew on their jobs</h2>
                <div className="gmr-cols">
                  {crew.lines.length === 0 ? (
                    <p className="gmr-small" style={{ marginTop: 6 }}>Nobody of our own crew has clocked hours on these jobs, so no wage comes off the margin.</p>
                  ) : (
                    <div className="gmr-scroll">
                      <table>
                        <tbody>
                          <tr><th>Job</th><th className="num">Clocked hours</th><th className="num">Wages</th><th className="num">Profit before</th><th className="num">Profit after</th></tr>
                          {crew.lines.map((l) => (
                            <tr key={l.id} data-testid={`gmr-crew-${l.id}`}>
                              <td title={l.name ?? undefined} style={{ whiteSpace: 'nowrap' }}>{l.number}</td>
                              <td className="num">{hoursWords(l.hours)}</td>
                              <td className="num"><Money amount={l.wages} /></td>
                              <td className="num"><Money amount={l.before} /></td>
                              <td className="num"><span className={l.after < 0 ? 'gmr-neg' : undefined}><Money amount={l.after} /></span></td>
                            </tr>
                          ))}
                          <tr className="total">
                            <td style={{ whiteSpace: 'nowrap' }}>All {jobsWords(counted)}</td>
                            <td className="num">{hoursWords(crew.hours)}</td>
                            <td className="num"><Money amount={crew.wages} /></td>
                            <td className="num"><Money amount={r.all.left} /></td>
                            <td className="num"><Money amount={crew.left} /></td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div>
                    <p className="gmr-small" style={{ marginTop: 0 }}>
                      <b>Clocked hours at the pay of the day.</b> Each hour costs what that person was paid on the day it was clocked. A raise changes the hours after it and none before it.
                    </p>
                    {crewPayGapWords(crew) ? (
                      <p className="gmr-small" data-testid="gmr-crew-gap">
                        <ValueSentence text={crewPayGapWords(crew)} />
                      </p>
                    ) : null}
                    <p className="gmr-small">
                      <b>Who sees this.</b> The wages show as one total for each job. This page opens for the owner and a dev alone.
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            <section className="gmr-bidding">
              <h2>Bidding their work</h2>
              {r.bidding && r.bidding.bids === 0 ? (
                <p className="gmr-small" style={{ marginTop: 6 }} data-testid="gmr-no-bids">This company has no bid on file from that day on, so bidding their work costs nothing here.</p>
              ) : r.bidding ? (
                <>
                  <div className="gmr-cols">
                    <table>
                      <tbody>
                        <tr><th>Trade</th><th className="num">Bids</th><th className="num">With hours</th><th className="num">Hours</th><th className="num">Wages</th></tr>
                        {r.bidding.byTrade.map((t) => (
                          <tr key={t.trade}><td>{t.trade}</td><td className="num">{t.bids}</td><td className="num">{t.withHours}</td><td className="num">{t.hours.toFixed(1)}</td><td className="num"><Money amount={t.wages} /></td></tr>
                        ))}
                        <tr className="total"><td>All</td><td className="num">{r.bidding.bids}</td><td className="num">{r.bidding.withHours}</td><td className="num">{r.bidding.hours.toFixed(1)}</td><td className="num"><Money amount={r.bidding.wages} /></td></tr>
                      </tbody>
                    </table>
                    <table>
                      <tbody>
                        <tr><th>Outcome</th><th className="num">Bids</th><th className="num">Hours</th><th className="num">Wages</th></tr>
                        {r.bidding.byOutcome.map((o) => (
                          <tr key={o.outcome}><td>{outcomeWords(o.outcome)}</td><td className="num">{o.bids}</td><td className="num">{o.hours.toFixed(1)}</td><td className="num"><Money amount={o.wages} /></td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {r.bidding.estimate != null && r.bidding.averagePerBid != null ? (
                    <p className="gmr-small">
                      The app holds time on {r.bidding.withHours} of the {r.bidding.bids} bids. Those average <Money amount={r.bidding.averagePerBid} /> each. Stretched across all {r.bidding.bids} that is <Money amount={r.bidding.estimate} />, the estimate used above.
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="gmr-small" style={{ marginTop: 6 }} data-testid="gmr-bidding-not-read">
                  {payAccess ? 'The cost of bidding their work is not on this page yet. Neither margin counts it.' : 'Your account does not read pay, so the cost of bidding their work is not on this page. Neither margin counts it.'}
                </p>
              )}
            </section>

            <h2>What these figures leave out</h2>
            <ul className="gmr-out">
              {crew ? (
                <li>
                  <b>Crew wages are pay only.</b> Payroll tax, burden and overhead are not stored, so none is counted.
                </li>
              ) : (
                <li data-testid="gmr-crew-left-out">
                  <b>Crew wages.</b> The app’s profit is the price less sub labor and parts.
                  {payAccess ? ' Our own crew’s hours on these jobs are not costed here.' : ' Your account does not read pay, so our crew’s wages are not on this page.'}
                </li>
              )}
              <li>
                <b>Price against bills.</b> A job’s price is not the sum of the bills sent.
                {r.leftOut.neverInvoiced > 0 ? <> <Money amount={r.leftOut.neverInvoiced} /> of the unpaid money has never been on a bill.</> : ' All of the unpaid money here has been on a bill.'}
              </li>
              {r.leftOut.noCost.jobs > 0 ? (
                <li>
                  <b>Cost missing.</b> {jobsWords(r.leftOut.noCost.jobs)} with <Money amount={r.leftOut.noCost.price} /> of price and no cost. {leftOutPullWords(r.leftOut.noCost.jobs, 'lift')}
                </li>
              ) : null}
              {r.leftOut.noPrice.jobs > 0 ? (
                <li>
                  <b>Price missing.</b> {jobsWords(r.leftOut.noPrice.jobs)} with <Money amount={r.leftOut.noPrice.cost} /> of cost and no price. {leftOutPullWords(r.leftOut.noPrice.jobs, 'sink')}
                </li>
              ) : null}
              {r.leftOut.without ? (
                <li>
                  <b>Without those jobs</b> the app’s profit is <Money amount={r.leftOut.without.left} />
                  {r.leftOut.without.marginPct == null ? <>. {NO_MARGIN_WITHOUT_WORDS}</> : <>, a <Pct pct={r.leftOut.without.marginPct} /> margin.</>}
                </li>
              ) : null}
              {r.leftOut.lost.length > 0 ? (
                <li>
                  <b>Jobs that lost money.</b>{' '}
                  {r.leftOut.lost.map((l, i) => (
                    <span key={l.id}>
                      {i > 0 ? ', ' : ''}
                      {l.number} by <Money amount={l.loss} />
                    </span>
                  ))}
                  .
                </li>
              ) : null}
              {r.undated > 0 ? (
                <li>
                  <b>Date missing.</b> {jobsWords(r.undated)} with no clocked day, no bill and no day added {r.undated === 1 ? 'is' : 'are'} left off.
                </li>
              ) : null}
            </ul>
            {footer}
          </div>

          <div className="gmr-sheet" data-testid="gmr-ledger">
            <h1>{companyName}: every job</h1>
            <p className="gmr-sub">A ledger of all {jobsWords(counted)} in dollars, largest price first in each group.</p>
            <div className="gmr-scroll">
              <table className="gmr-ledger">
                <tbody>
                  <tr>
                    <th>Job</th><th>Started</th><th className="num">Price</th><th className="num">Sub labor</th><th className="num">Parts</th><th className="num">Left</th>{crew ? <><th className="num">Crew wages</th><th className="num">After crew</th></> : null}<th className="num">Paid</th><th className="num">Unpaid</th>{crew ? null : <th>Open bill</th>}<th>Where it stands</th>
                  </tr>
                  <LedgerRows title="This company is the customer" lines={r.customer.lines} totals={r.customer.totals} day={day} crew={!!crew} />
                  <LedgerRows title="This company is the GC only" lines={r.gcOnly.lines} totals={r.gcOnly.totals} day={day} crew={!!crew} />
                  <tr className="total">
                    <td>All {jobsWords(counted)}</td>
                    <td />
                    <TotalsCells t={r.all} crew={!!crew} />
                    {crew ? null : <td />}
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="gmr-small">
              {crew
                ? 'Left is the price less sub labor and parts, the app’s own figure. Crew wages is the job’s clocked hours at the pay of the day. After crew is what is left once they are taken off.'
                : 'Left is the price less sub labor and parts. It counts no crew wages. Open bill is the day of the oldest bill still open.'}{' '}
              Started is the first clocked day. A job nobody clocked on reads its first bill’s day, and a job with no bill reads the day it was added. Those two are marked.
            </p>
            {footer}
          </div>
        </>
      )}
    </div>
  )
}
