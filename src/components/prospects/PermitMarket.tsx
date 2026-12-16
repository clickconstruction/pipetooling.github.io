import { useMemo, useState, type CSSProperties } from 'react'
import { EmptyState } from '../EmptyState'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { PermitChip } from '../bids/PermitChip'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { FindNamesSheet } from '../bids/FindNamesSheet'
import { BuilderSheet } from './PermitBuilders'
import { PermitCallList } from './PermitCallList'
import { WhoHoldsByCompany } from './PermitMarketHolders'
import { HowMuchIsBuilt, WhoHoldsTheWork } from './PermitMarketShape'
import type { Researcher } from './PermitSkimDeck'
import { useBuilderAnswers } from '../../hooks/useBuilderAnswers'
import { useBuilderNames } from '../../hooks/useBuilderNames'
import { usePermitMarket } from '../../hooks/usePermitMarket'
import { usePermitRecordsStart } from '../../hooks/usePermitRecordsStart'
import { reachDay, reachWords, recordsReach } from '../../lib/research/permitReach'
import { cityNamesPlumbers, type BuilderRow } from '../../lib/research/permitBuilders'
import { callChips, callRows, callRowsShowing, callTiles, foldCallAnswers, trendKnown, valuesReliable } from '../../lib/research/permitCallList'
import { foldLookups } from '../../lib/research/builderLookups'
import { builderTies, noValueBandsWords, permitsByKind, permitsByMonth, plumbersByJobs, valueBands, valueBandsWords } from '../../lib/research/permitMarketShape'
import { withAnsweredBids } from '../../lib/research/builderAnswers'
import { foldBuilderRows } from '../../lib/research/builderNames'
import type { BuilderAnswersGround } from '../../lib/research/builderAnswersIo'
import type { ResearchPermitRow } from '../../lib/research/permitResearch'
import {
  BID_COMPANY_PERMITS_HEAD,
  BID_COMPANY_SHOWING,
  BID_COMPANY_SHOWING_WORDS,
  bidCompanies,
  bidCompaniesShowing,
  bidCompanyChipCounts,
  builtTile,
  clockAt,
  clockDaysWords,
  clockMiddleNearStart,
  clockNote,
  clockWaitingNote,
  clockScaleDays,
  clockTile,
  clockTitle,
  companyCountsWords,
  marketClocks,
  readsWords,
  type BidCompany,
  type BidCompanyPermits,
  type BidCompanyShowing,
  type MarketClock,
} from '../../lib/research/permitMarket'

/**
 * Permits, Market (punch list #405): the opinion beside Builders. Builders is where a name is
 * looked up. Market says what the permits mean for us: who to call, whether the companies we
 * price for build in the cities we read, and how long there is to call once a city shows a job.
 *
 * Six parts, in order. **Call this week** ([`PermitCallList`]) is five builders with their
 * reasons as tags. **Do the companies we bid build here?** lists every company we priced a job
 * for in two years beside the permits its names pulled, with what that reads as. A name on the
 * row opens the builder's sheet, the one Builders opens. A company with no permit on record
 * offers **Tie a name**, since it may file under a person or another name. **The clock** draws
 * the quarter marks of the days between two dates on the city's permits. **Who holds the work**
 * is drawn only where the permits name plumbers. **Who holds the work, by company**
 * ([`WhoHoldsByCompany`], punch list #465) draws the companies with the most dollars declared over
 * every city, each with its two shares. **How much is being built** counts the city's
 * commercial permits by month, kind and size. Four tiles sit over them.
 *
 * Values in place: every count, span of days, amount and name on the page is worked out by the
 * app, so each is drawn plain bold and none is a press. The tiles, the table's columns and the
 * bars stand apart already. A sentence comes from a kernel that marked its values, and is drawn
 * with `ValueSentence`.
 */
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.78rem', lineHeight: 1.45 }
const chip = (on: boolean): CSSProperties => ({ padding: '5px 11px', borderRadius: 999, fontSize: '0.78rem', border: `1px solid ${on ? '#2563eb' : 'var(--border)'}`, background: on ? 'var(--bg-blue-tint)' : 'var(--surface)', color: on ? 'var(--text-blue-800)' : 'var(--text-base)', fontWeight: on ? 600 : 400, minHeight: 32, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' })
const th: CSSProperties = { textAlign: 'left', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, padding: '8px 10px', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }
const td: CSSProperties = { padding: '9px 10px', borderBottom: '1px solid var(--border)', verticalAlign: 'top', fontSize: '0.8125rem' }
const num: CSSProperties = { ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
const smallPress: CSSProperties = { background: 'var(--surface)', color: 'var(--text-base)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: '0.8125rem', minHeight: 34, cursor: 'pointer', fontFamily: 'inherit' }
const linkPress: CSSProperties = { background: 'none', border: 0, padding: 0, fontFamily: 'inherit', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-link)', cursor: 'pointer', textAlign: 'left' }
// A press inside a line of small words: the underline alone marks it, in the words' own colour.
const wordPress: CSSProperties = { background: 'none', border: 0, padding: 0, fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', cursor: 'pointer', textDecoration: 'underline dotted', textUnderlineOffset: 2 }
const tile: CSSProperties = { border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', padding: '10px 12px', minWidth: 0 }
const section: CSSProperties = { borderTop: '1px solid var(--border)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }
const heading: CSSProperties = { margin: 0, fontSize: '0.9375rem', fontWeight: 600 }

type Opened = { city: string; row: BuilderRow }

/** Under The clock when a read it stands on failed. The call list above says why, with Retry. */
const CLOCK_UNREAD = 'The permits did not load, so no clock is drawn.'

export function PermitMarket({
  city,
  authUserId,
  todayYmd,
  isMobile,
  rows,
  rowsLoading,
  rowsError,
  onRetryRows,
  researchers,
  onChanged,
  onOpenPermit,
}: {
  city: string
  authUserId: string
  todayYmd: string
  isMobile: boolean
  /** Every permit the tab holds for the city, with the plumbing permit that counts for each. The open jobs, the plumbers and the plumber clock read them. */
  rows: readonly ResearchPermitRow[]
  rowsLoading: boolean
  /** Why the tab's rows could not be read, when their read failed. The open jobs come off them, so the call list waits. */
  rowsError: string | null
  /** Reads the tab's rows again after a read that failed. */
  onRetryRows: () => void
  /** The people a pursue can be handed to. */
  researchers: readonly Researcher[]
  /** A mark, a kind or a verdict changed: the deck's rows carry them, so they read again. */
  onChanged: () => void
  /** A job open now was pressed: the tab opens The building on it. */
  onOpenPermit: (row: ResearchPermitRow) => void
}) {
  const market = usePermitMarket(city, todayYmd)
  const answers = useBuilderAnswers()
  const ground = answers.ground
  const [showing, setShowing] = useState<BidCompanyShowing>('builds')
  const [opened, setOpened] = useState<Opened | null>(null)
  const [tying, setTying] = useState<BidCompany | null>(null)

  // The names a person folded together on Builders (punch list #465, step 6): one company here too.
  const names = useBuilderNames()
  const companies = useMemo(
    () => (market.ground ? bidCompanies({ bids: market.ground.bids, builders: market.ground.builders, book: ground?.book ?? null, names: names.book, todayYmd }) : []),
    [market.ground, ground, names.book, todayYmd],
  )
  const counts = useMemo(() => bidCompanyChipCounts(companies), [companies])
  const list = useMemo(() => bidCompaniesShowing(companies, showing), [companies, showing])
  // The city's Builders rows with the bids a tie adds, as Builders shows them.
  const cityBuilders = useMemo(() => {
    const raw = market.ground?.builders.find((c) => c.city === city)?.rows ?? []
    return ground ? withAnsweredBids(raw, ground.book, ground.bids, todayYmd) : [...raw]
  }, [market.ground, city, ground, todayYmd])
  const namesPlumbers = useMemo(() => cityNamesPlumbers(cityBuilders), [cityBuilders])
  // The call list offers a company once: its names are one row, added up as Builders adds them.
  const callBuilders = useMemo(() => {
    const raw = market.ground?.builders.find((c) => c.city === city)?.rows ?? []
    const folded = foldBuilderRows(raw, names.book)
    return ground ? withAnsweredBids(folded, ground.book, ground.bids, todayYmd) : folded
  }, [market.ground, city, names.book, ground, todayYmd])
  const permits = market.permits
  const clocks = useMemo(() => marketClocks({ city, applications: permits ?? [], rows, namesPlumbers, todayYmd }), [city, permits, rows, namesPlumbers, todayYmd])
  const scale = clockScaleDays(clocks)

  // How far back the city's counts can see, and whether two ninety-day halves fit inside that.
  const recordsStart = usePermitRecordsStart(city)
  const reachSays = useMemo(() => reachWords(recordsReach(recordsStart, todayYmd), todayYmd), [recordsStart, todayYmd])
  const known = trendKnown(recordsStart, todayYmd)
  const hasApplications = useMemo(() => (permits ?? []).some((p) => p.stage === 'applied'), [permits])
  const reliable = useMemo(() => valuesReliable(permits ?? []), [permits])
  const standings = useMemo(() => foldCallAnswers(market.answers ?? [], todayYmd), [market.answers, todayYmd])
  // The open jobs come off the tab's rows, so the list waits for them: an order that shifts under the reader is worse than a wait.
  // A read the list is built from failed: the list says so and waits. Drawn without it, the list reads as empty, or as having no job open.
  const callError = market.permitsError ?? rowsError
  // What was looked up is waited for too: a checked lookup moves a name in the order.
  const lookups = useMemo(() => foldLookups(market.lookups?.rows ?? [], market.lookups?.checks ?? []), [market.lookups])
  const callLoading = callError == null && (permits == null || market.answers == null || market.lookups == null || rowsLoading)
  const retryCall = () => {
    if (market.permitsError) market.reloadPermits()
    if (market.answersError) market.reloadAnswers()
    if (market.lookupsError) market.reloadLookups()
    if (rowsError) onRetryRows()
  }
  const callList = useMemo(() => (permits ? callRows({ builders: callBuilders, permits, rows, standings, lookups, recordsStartYmd: recordsStart, todayYmd }) : []), [permits, callBuilders, rows, standings, lookups, recordsStart, todayYmd])
  const chips = useMemo(() => callChips({ trendKnown: known, hasApplications, valuesReliable: reliable }), [known, hasApplications, reliable])
  const board = useMemo(() => plumbersByJobs(rows, todayYmd), [rows, todayYmd])
  const ties = useMemo(() => builderTies(rows, todayYmd), [rows, todayYmd])
  const months = useMemo(() => permitsByMonth(permits ?? [], todayYmd, recordsStart), [permits, todayYmd, recordsStart])
  const kinds = useMemo(() => permitsByKind(permits ?? []), [permits])
  const sizeWords = useMemo(() => {
    const bands = valueBands(permits ?? [])
    return bands ? valueBandsWords(bands) : noValueBandsWords(city, permits ?? [])
  }, [permits, city])

  /** A name on a company's row: the builder's sheet, with the bids a tie adds, as Builders opens it. */
  const openSource = (s: Pick<BidCompanyPermits, 'city' | 'builderKey'>) => {
    const row = market.ground?.builders.find((c) => c.city === s.city)?.rows.find((r) => r.key === s.builderKey)
    if (!row) return
    setOpened({ city: s.city, row: ground ? (withAnsweredBids([row], ground.book, ground.bids, todayYmd)[0] ?? row) : row })
  }

  if (market.loading && !market.ground) return <div style={muted}>Reading the market…</div>
  if (market.error && !market.ground) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', color: 'var(--text-red-700)', fontSize: '0.875rem' }}>
        <span>{market.error}</span>
        <button type="button" onClick={market.reload} style={smallPress}>
          Retry
        </button>
      </div>
    )
  }

  const tiles = [...(callLoading || callError ? [] : callTiles(callRowsShowing(callList, 'week'))), builtTile(companies), clockTile(clocks)].filter((t): t is { value: string; words: string } => t != null)
  const whereLine = (c: BidCompany) =>
    c.sources.length === 0 ? null : (
      <span style={muted}>
        {c.sources.map((s, i) => (
          <span key={`${s.city}:${s.builderKey}`}>
            {i > 0 ? ' · ' : ''}
            <button type="button" onClick={() => openSource(s)} title={`${s.name}, on ${s.city}’s permits. Opens the builder.`} style={wordPress}>
              {s.city} {s.permits}
              {s.tied ? `, as ${s.name}` : ''}
            </button>
          </span>
        ))}
      </span>
    )
  const readsCell = (c: BidCompany) => {
    const r = readsWords(c)
    return (
      <span style={{ display: 'inline-flex', gap: 6, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <PermitChip chip={{ words: r.tag, tone: r.tone }} />
        <span style={muted}>
          <ValueSentence text={r.hint} />
        </span>
        {c.reads === 'no_permit' && c.customerIds.length > 0 && (
          <button type="button" onClick={() => setTying(c)} aria-label={`Tie a name to ${c.name}`} style={linkPress}>
            Tie a name
          </button>
        )}
      </span>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div data-market-tiles style={{ display: 'grid', gridTemplateColumns: `repeat(${isMobile ? 2 : 4}, minmax(0, 1fr))`, gap: 8 }}>
        {tiles.map((t) => (
          <div key={t.words} style={tile}>
            <strong style={{ display: 'block', fontSize: '1.375rem', lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{t.value}</strong>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t.words}</span>
          </div>
        ))}
      </div>

      <PermitCallList
        city={city}
        authUserId={authUserId}
        todayYmd={todayYmd}
        isMobile={isMobile}
        list={callList}
        chips={chips}
        builders={callBuilders}
        standings={standings}
        rows={rows}
        loading={callLoading}
        error={callError}
        answersError={market.answersError}
        lookupsError={market.lookupsError}
        onRetry={retryCall}
        reach={reachSays}
        trendKnown={known}
        hasApplications={hasApplications}
        recordsStart={recordsStart ? reachDay(recordsStart, todayYmd) : null}
        researchers={researchers}
        onAnswered={market.reloadAnswers}
        onLookupChecked={market.reloadLookups}
        onChanged={onChanged}
        onOpenBuilder={(row) => setOpened({ city, row })}
        onOpenPermit={onOpenPermit}
      />

      <section aria-labelledby="market-bid-table" style={section}>
        <div>
          <h3 id="market-bid-table" style={heading}>
            Do the companies we bid build here?
          </h3>
          <div style={muted}>Every company we priced a job for in two years, beside the commercial permits its names pulled in twelve months in the cities we read. This is where estimating hours go.</div>
        </div>
        <div role="group" aria-label="Which companies" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {BID_COMPANY_SHOWING.map((s) => (
            <button key={s} type="button" aria-pressed={showing === s} onClick={() => setShowing(s)} style={chip(showing === s)}>
              {BID_COMPANY_SHOWING_WORDS[s]} {counts[s]}
            </button>
          ))}
        </div>

        {answers.error && (
          <div style={{ ...muted, color: 'var(--text-red-700)' }}>
            <div>{answers.error}</div>
            <div style={muted}>Until the answers on names read, a company’s permits count its exact name only.</div>
          </div>
        )}

        {companies.length === 0 ? (
          <EmptyState {...emptyWordsWithPress(emptyWords({ kind: 'data', noun: 'bids in the last two years', page: { label: 'Bids', tail: 'is where a bid is made.' } }), { to: '/bids' })} compact />
        ) : list.length === 0 ? (
          showing === 'builds' ? (
            <EmptyState main="No company we bid has a permit on record under its own name." next={{ label: BID_COMPANY_SHOWING_WORDS.no_permit, onPress: () => setShowing('no_permit') }} tail="lists them, each with Tie a name." compact />
          ) : showing === 'tie' ? (
            <EmptyState main="No name on the permits looks like a company we bid." next={{ label: BID_COMPANY_SHOWING_WORDS.no_permit, onPress: () => setShowing('no_permit') }} tail="lists every company to tie by hand." compact />
          ) : (
            <EmptyState main="Nothing waiting on a tie. Every company we bid has a permit on record." compact />
          )
        ) : isMobile ? (
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', overflow: 'hidden' }}>
            {list.map((c, i) => (
              <div key={c.key} data-market-company={c.key} style={{ display: 'grid', gap: 4, padding: '11px 14px', borderTop: i === 0 ? 0 : '1px solid var(--border)' }}>
                <strong style={{ fontSize: '0.9375rem' }}>{c.name}</strong>
                <span data-company-counts style={{ fontSize: '0.8125rem' }}>
                  <ValueSentence text={companyCountsWords(c)} />
                </span>
                {whereLine(c)}
                {readsCell(c)}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 720 }}>
              <thead>
                <tr>
                  <th style={th}>Company</th>
                  <th style={{ ...th, textAlign: 'right' }}>Our bids</th>
                  <th style={{ ...th, textAlign: 'right' }}>Won</th>
                  <th style={{ ...th, textAlign: 'right' }}>{BID_COMPANY_PERMITS_HEAD}</th>
                  <th style={th}>Reads as</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.key} data-market-company={c.key}>
                    <td style={td}>
                      <strong>{c.name}</strong>
                      {c.sources.length > 0 && (
                        <>
                          <br />
                          {whereLine(c)}
                        </>
                      )}
                    </td>
                    <td style={num}>{c.bids}</td>
                    <td style={num}>{c.won}</td>
                    <td style={num}>{c.permits}</td>
                    <td style={td}>{readsCell(c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div style={muted}>
          A bid counts under its customer’s name. A permit counts under that exact name, or under a name a person tied to the customer. No permit on record is not “never builds”: the company may file under a person, an expediter or another name. <strong>Tie a name</strong> finds it. A city’s count reaches back twelve months, or to the day its records start.
        </div>
      </section>

      <div style={{ ...section, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
        <section aria-labelledby="market-clock" style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
          <div>
            <h3 id="market-clock" style={heading}>
              The clock
            </h3>
            <div style={muted}>How long you have, from the day the city first shows a job.</div>
          </div>
          {clocks.length === 0 ? (
            <div style={muted}>{rowsLoading || (permits == null && !market.permitsError) ? 'Reading the permits…' : market.permitsError || rowsError ? CLOCK_UNREAD : `${city}’s permits carry too few pairs of dates to draw a clock yet.`}</div>
          ) : (
            clocks.map((c) => <ClockBar key={c.kind} clock={c} scale={scale} />)
          )}
        </section>
        {namesPlumbers && board.jobs > 0 && (
          <WhoHoldsTheWork
            city={city}
            board={board}
            ties={ties}
            onOpenBuilder={(key) => {
              const row = cityBuilders.find((b) => b.key === key)
              if (row) setOpened({ city, row })
            }}
          />
        )}
      </div>

      <WhoHoldsByCompany
        ground={ground}
        todayYmd={todayYmd}
        isMobile={isMobile}
        onOpenBuilder={(key) => {
          // The sheet is one city's: this city's where the name files here, else the first city it files in.
          const cities = market.ground?.builders ?? []
          const at = cities.find((c) => c.city === city && c.rows.some((r) => r.key === key)) ?? cities.find((c) => c.rows.some((r) => r.key === key))
          if (at) openSource({ city: at.city, builderKey: key })
        }}
      />

      {permits != null && permits.length > 0 && (
        <div style={{ ...section, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
          <HowMuchIsBuilt city={city} months={months} kinds={kinds} sizeWords={sizeWords} />
        </div>
      )}

      {opened && (
        <MarketBuilderSheet
          opened={opened}
          authUserId={authUserId}
          todayYmd={todayYmd}
          namesPlumbers={cityNamesPlumbers(market.ground?.builders.find((c) => c.city === opened.city)?.rows ?? [])}
          ground={ground}
          onAnswered={answers.reload}
          onLookupChecked={market.reloadLookups}
          onClose={() => setOpened(null)}
          onSaved={() => {
            market.reload()
            onChanged()
          }}
        />
      )}
      {tying && (
        <FindNamesSheet
          customerIds={tying.customerIds}
          customerName={tying.name}
          onClose={() => {
            setTying(null)
            // A tie made on the sheet moves the company's count.
            answers.reload()
          }}
        />
      )}
    </div>
  )
}

/** One clock: the middle half as a band, the middle as a mark with its days. */
function ClockBar({ clock, scale }: { clock: MarketClock; scale: number }) {
  const { q1, median, q3 } = clock.spread
  const left = clockAt(q1, scale)
  const width = Math.max(1.5, clockAt(q3, scale) - left)
  const mid = clockAt(median, scale)
  // A middle close to the bar's start is said beside the first word: under its mark the two run together on a phone.
  const near = clockMiddleNearStart(mid)
  const days = { whiteSpace: 'nowrap', color: 'var(--text-strong)' } as const
  const waiting = clockWaitingNote(clock)
  return (
    <div data-market-clock={clock.kind}>
      <div style={{ fontSize: '0.8125rem', fontWeight: 600 }}>{clockTitle(clock)}</div>
      <div role="img" aria-label={`${clockTitle(clock)}. The middle is ${clockDaysWords(median)}. The middle half is ${q1} to ${q3} days.`} style={{ position: 'relative', height: 22, background: 'var(--bg-200)', borderRadius: 8, margin: '8px 0 4px' }}>
        <span style={{ position: 'absolute', top: 0, bottom: 0, left: `${left}%`, width: `${width}%`, background: 'var(--border-blue)', borderRadius: 8 }} />
        <span style={{ position: 'absolute', top: -3, bottom: -3, left: `${mid}%`, width: 2, background: 'var(--text-strong)' }} />
      </div>
      <div style={{ position: 'relative', height: 18, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
        <span data-clock-start style={{ position: 'absolute', left: 0, display: 'flex', gap: 8, whiteSpace: 'nowrap' }}>
          {clock.kind === 'application' ? 'applied' : 'issued'}
          {near && <strong style={days}>{clockDaysWords(median)}</strong>}
        </span>
        {!near && <strong style={{ ...days, position: 'absolute', left: `${Math.min(80, mid)}%`, transform: 'translateX(-50%)' }}>{clockDaysWords(median)}</strong>}
        <span style={{ position: 'absolute', right: 0 }}>{scale} days</span>
      </div>
      <div data-clock-note style={{ ...muted, marginTop: 4 }}>
        <ValueSentence text={clockNote(clock)} />
      </div>
      {waiting && (
        <div data-clock-waiting style={{ ...muted, marginTop: 4 }}>
          <ValueSentence text={waiting} />
        </div>
      )}
    </div>
  )
}

/** The builder's sheet Builders opens, for a name on a company's row. Its counts say how far back that city's records reach. */
function MarketBuilderSheet({ opened, authUserId, todayYmd, namesPlumbers, ground, onAnswered, onLookupChecked, onClose, onSaved }: { opened: Opened; authUserId: string; todayYmd: string; namesPlumbers: boolean; ground: BuilderAnswersGround | null; onAnswered: () => void; /** A fact checked on the sheet: the call list behind it reads the lookups again. */ onLookupChecked: () => void; onClose: () => void; onSaved: () => void }) {
  const recordsStart = usePermitRecordsStart(opened.city)
  const reach = useMemo(() => recordsReach(recordsStart, todayYmd), [recordsStart, todayYmd])
  return <BuilderSheet pageLink row={opened.row} city={opened.city} authUserId={authUserId} todayYmd={todayYmd} reach={reach} namesPlumbers={namesPlumbers} ground={ground} onAnswered={onAnswered} onLookupChecked={onLookupChecked} onClose={onClose} onSaved={onSaved} />
}
