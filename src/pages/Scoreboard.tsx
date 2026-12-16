import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useIsNarrowScreen } from '../hooks/useIsNarrowScreen'
import { canOpenScoreboard } from '../lib/scoreboard/scoreboardAccess'
import { pageGate } from '../lib/roleGate'
import { todayYmdInAppTz } from '../utils/dateUtils'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import OfflineRetryPanel from '../components/OfflineRetryPanel'
import { BridgeSisterTabs } from '../components/bridge/BridgeSisterTabs'
import { EmptyState } from '../components/EmptyState'
import { ValueSentence, WorkedOutValue } from '../components/valuesInPlace/ValuesInPlace'
import { NO_OUR_NAMES, OUR_NAMES_CARD, OUR_NAMES_TAB, ourNameKeys, type OurNames } from '../lib/research/ourNames'
import { loadOurNames } from '../lib/research/ourNamesIo'
import {
  SCORE_MEASURE_WORDS,
  SCORE_OPENS_ON,
  SCORE_SPAN_WORDS,
  nextUpWords,
  ourPlaceWords,
  placeByCity,
  scoreboard,
  shareWords,
  type ScoreMeasure,
  type ScoreSpan,
} from '../lib/scoreboard/scoreboard'
import {
  COMMERCIAL_NOTE,
  cityChipWords,
  countedWords,
  leftOutOf,
  leftOutWords,
  listShown,
  ourNamesWords,
  permitsForMeasure,
  reachLineWords,
  scorePermitsOf,
  unnamedCitiesWords,
  withMostForFrom,
  type ScoreboardDoc,
} from '../lib/scoreboard/scoreboardRead'
import { SCORE_CITIES, loadScoreRecordsStarts, loadScoreboardDoc } from '../lib/scoreboard/scoreboardIo'
import {
  MONTH_LINE_COUNT_WORDS,
  isOpeningView,
  monthLine,
  monthLineWords,
  movedCell,
  ourMovedWords,
  placesMoved,
  showsMoved,
  sparkName,
  sparkPoints,
} from '../lib/scoreboard/scoreboardMonths'
import { NO_SCORE_MONTHS, loadScoreMonths, type ScoreMonthsRead } from '../lib/scoreboard/scoreboardMonthsIo'

/**
 * The Scoreboard (punch list #466, step 2): our plumbing permits beside every other plumber's across the five cities
 * we read, Austin to San Antonio. Our place large, what the next place up would take, two switches for what is
 * counted and how far back, a chip a city, and the list from first place down to us.
 *
 * One read on opening hands over twelve months of permits, and every switch and chip counts what is already held.
 * The page writes nothing. The owner and a dev open it, as they open the Bridge. The rules are `lib/scoreboard`.
 *
 * Since step 4 the page also reads the record the morning pull keeps, one row a month (`scoreboard_months`): the
 * third tile draws our place by month, and on the count the record is kept by (every permit, twelve months, all five
 * cities) the first tile says how far we moved since last month and the list says how far each plumber did.
 */

/** Settings → Company, open on the card that holds the names that are us. */
const OUR_NAMES_DOOR = `/settings?tab=${OUR_NAMES_TAB}#${OUR_NAMES_CARD.anchor}`

const MEASURES: readonly ScoreMeasure[] = ['permits', 'jobs']
const SPANS: readonly ScoreSpan[] = ['year', 'ninety', 'month']

const tile: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '0.7rem 0.85rem', minWidth: 0 }
const tileLabel: CSSProperties = { fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.08em', color: 'var(--text-muted)', textTransform: 'uppercase' }
const small: CSSProperties = { fontSize: '0.82rem', lineHeight: 1.45, margin: '0.2rem 0 0' }
const foot: CSSProperties = { fontSize: '0.78rem', lineHeight: 1.5, color: 'var(--text-muted)', margin: '0.35rem 0 0' }
const cell: CSSProperties = { textAlign: 'left', padding: '6px 10px', borderTop: '1px solid var(--border)', verticalAlign: 'middle' }
const head: CSSProperties = { ...cell, borderTop: 0, fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', background: 'var(--bg-subtle)', whiteSpace: 'nowrap' }

/** One side of a switch. The open side is the app's blue press under white words. */
function segStyle(on: boolean, phone: boolean): CSSProperties {
  return {
    fontFamily: 'inherit',
    fontSize: '0.8rem',
    border: 0,
    padding: phone ? '0 12px' : '5px 11px',
    minHeight: phone ? 44 : undefined,
    cursor: 'pointer',
    background: on ? '#2563eb' : 'var(--surface)',
    color: on ? '#ffffff' : 'var(--text-base)',
    fontWeight: on ? 700 : 400,
  }
}

function chipStyle(on: boolean, phone: boolean): CSSProperties {
  return {
    fontFamily: 'inherit',
    fontSize: '0.78rem',
    borderRadius: 999,
    padding: phone ? '0 12px' : '3px 11px',
    minHeight: phone ? 44 : undefined,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    whiteSpace: 'nowrap',
    border: `1px solid ${on ? '#2563eb' : 'var(--border)'}`,
    background: on ? 'var(--bg-blue-tint)' : 'var(--surface)',
    color: 'var(--text-base)',
    fontWeight: on ? 700 : 400,
  }
}

function Switch<K extends string>({ name, sides, words, value, onPick, phone }: { name: string; sides: readonly K[]; words: Record<K, string>; value: K; onPick: (k: K) => void; phone: boolean }) {
  return (
    <span role="group" aria-label={name} style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: 'var(--surface)' }}>
      {sides.map((k) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)} style={segStyle(value === k, phone)}>
          {words[k]}
        </button>
      ))}
    </span>
  )
}

function Tile({ label, ours = false, children }: { label: string; ours?: boolean; children: ReactNode }) {
  return (
    <div style={ours ? { ...tile, border: '2px solid #15803d' } : tile}>
      <div style={tileLabel}>{label}</div>
      {children}
    </div>
  )
}

type Starts = Array<{ city: string; recordsStartYmd: string | null }>

const SPARK = { width: 150, height: 34 }
/** A move's colour: up is the page's green, down the app's red, no change muted. */
const MOVED_COLOR = { up: 'var(--text-green-700)', down: 'var(--text-red-700)', none: 'var(--text-muted)' } as const

export default function Scoreboard() {
  const { user, role, loading: authLoading } = useAuth()
  const phone = useIsNarrowScreen()
  const todayYmd = useMemo(() => todayYmdInAppTz(), [])
  const allowed = canOpenScoreboard(role) && !!user?.id

  // undefined while the read is out, null before the function is on the database.
  const [doc, setDoc] = useState<ScoreboardDoc | null | undefined>(undefined)
  const [ours, setOurs] = useState<OurNames>(NO_OUR_NAMES)
  const [starts, setStarts] = useState<Starts>([])
  const [months, setMonths] = useState<ScoreMonthsRead>(NO_SCORE_MONTHS)
  const [failure, setFailure] = useState<OfflineRecoveryLastError | null>(null)
  const [measure, setMeasure] = useState<ScoreMeasure>(SCORE_OPENS_ON.measure)
  const [span, setSpan] = useState<ScoreSpan>(SCORE_OPENS_ON.span)
  const [city, setCity] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [showBuilders, setShowBuilders] = useState(false)

  const load = useCallback(async () => {
    setFailure(null)
    try {
      const [read, names, reach, kept] = await Promise.all([loadScoreboardDoc(todayYmd), loadOurNames(), loadScoreRecordsStarts(), loadScoreMonths(todayYmd)])
      setDoc(read)
      setOurs(names)
      setStarts(reach)
      setMonths(kept)
    } catch (e) {
      setFailure(recoveryFailureFromError(e, 'Could not read the permits.'))
    }
  }, [todayYmd])

  useEffect(() => {
    if (allowed) void load()
  }, [allowed, load])

  const lists = useMemo(() => (doc ? scorePermitsOf(doc) : null), [doc])
  const ourKeys = useMemo(() => ourNameKeys(ours), [ours])
  const ourName = ours.companyName

  const view = useMemo(() => {
    if (!lists) return null
    const counted = permitsForMeasure(lists, measure)
    const o = { ourKeys, todayYmd, measure, span, ourName }
    const all = scoreboard(counted, o)
    const here = city == null ? all : scoreboard(counted, { ...o, city })
    // A plumber's own permit names no builder, so the every-permit list takes it from the year's commercial jobs.
    const board = measure === 'permits' ? withMostForFrom(here, scoreboard(lists.jobs, { ourKeys, todayYmd, measure: 'jobs', span: 'year', ourName })) : here
    return { board, all, cities: placeByCity(counted, SCORE_CITIES, o) }
  }, [lists, ourKeys, todayYmd, measure, span, ourName, city])

  // A hard load waits for the role before it decides (`pageGate`), as the Bridge does.
  const gate = pageGate({ loading: authLoading, user, role }, (r) => canOpenScoreboard(r))
  if (gate === 'wait') return null
  if (gate === 'away') return <Navigate to="/dashboard" replace />

  const pick = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setOpen(false)
  }
  const board = view?.board ?? null
  const list = board ? listShown(board, open) : null
  const first = board?.lines[0] ?? null
  const leftOut = doc && measure === 'permits' ? leftOutWords(leftOutOf(doc, { todayYmd, span, city })) : null
  const unnamed = view && city == null ? unnamedCitiesWords(view.cities) : null
  const reach = span === 'year' ? reachLineWords(city == null ? starts : starts.filter((s) => s.city === city), todayYmd) : null
  // A phone gives the plumber's name the room: a shorter bar and tighter cells.
  const barWidth = phone ? 30 : 150
  const tight: CSSProperties = phone ? { paddingLeft: 6, paddingRight: 6 } : {}
  const countHead = measure === 'jobs' ? 'Jobs' : 'Permits'
  // The record is kept by one count, so the places moved are drawn on that view alone.
  const opening = isOpeningView(measure, span, city)
  const line = monthLine(months.rows, todayYmd)
  const spark = sparkPoints(line, SPARK.width, SPARK.height)
  const ourMoved = ourMovedWords({ nowPlace: board?.ours?.place ?? null, rows: months.rows, todayYmd, opening })
  const moved = !phone && showsMoved(opening, months.lastMonthPlaces)

  return (
    <div style={{ padding: '0.25rem 0 3rem' }} data-testid="scoreboard-page">
      {/* The row of tabs is the first thing the page draws, and its lit tab is the page's one heading (punch list #466, step 3). */}
      <BridgeSisterTabs role={role} />
      <p style={{ ...small, color: 'var(--text-muted)', margin: '0 0 0.7rem' }}>Our plumbing permits beside every other plumber’s, Austin to San Antonio.</p>

      <OfflineRetryPanel surface="scoreboard" failure={failure} onRetry={load} idempotent />

      {failure ? null : doc === undefined ? (
        <p style={{ ...small, color: 'var(--text-muted)' }} data-testid="scoreboard-reading">
          Reading the permits of the five cities…
        </p>
      ) : doc === null || !view || !board || !list ? (
        <p style={small} data-testid="scoreboard-not-yet">
          The Scoreboard’s count is not on the database yet. It arrives with the next database update.
        </p>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: phone ? '1fr' : 'minmax(0, 1.1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
            <Tile label="Our place" ours>
              {board.ours ? (
                <div style={{ fontSize: '2.5rem', fontWeight: 800, lineHeight: 1.05, color: 'var(--text-green-700)' }} data-testid="scoreboard-our-place">
                  #{board.ours.place}
                </div>
              ) : null}
              <p style={small} data-testid="scoreboard-our-words">
                <ValueSentence text={ourPlaceWords(board, measure)} />
              </p>
              {ourMoved ? (
                <p style={small} data-testid="scoreboard-our-moved">
                  <ValueSentence text={ourMoved} />
                </p>
              ) : null}
              {board.ours ? null : (
                <p style={small}>
                  <Link to={OUR_NAMES_DOOR} style={{ color: 'var(--text-link)', fontWeight: 600 }}>
                    Check the names that are us
                  </Link>
                </p>
              )}
            </Tile>
            <Tile label="The next place up">
              <p style={{ ...small, fontSize: '0.95rem' }} data-testid="scoreboard-next-up">
                <ValueSentence text={nextUpWords(board, measure)} />
              </p>
              {first && board.ours && board.ours.place > 1 ? (
                <p style={{ ...small, color: 'var(--text-muted)' }}>
                  First place has <WorkedOutValue>{first.count.toLocaleString('en-US')}</WorkedOutValue>.
                </p>
              ) : null}
            </Tile>
            <Tile label="Our place by month">
              {spark ? (
                <svg viewBox={`0 0 ${SPARK.width} ${SPARK.height}`} width={SPARK.width} height={SPARK.height} role="img" aria-label={sparkName(line)} style={{ display: 'block', margin: '0.3rem 0 0', maxWidth: '100%', overflow: 'visible' }} data-testid="scoreboard-month-line">
                  <polyline points={spark.points} fill="none" stroke="#15803d" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  <circle cx={spark.last.x} cy={spark.last.y} r={3} fill="#15803d" />
                </svg>
              ) : null}
              <p style={small} data-testid="scoreboard-month-words">
                <ValueSentence text={monthLineWords(line, months.rows)} />
              </p>
              <p style={{ ...small, color: 'var(--text-muted)' }}>{MONTH_LINE_COUNT_WORDS}</p>
            </Tile>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '0.7rem 0 0.4rem' }}>
            <Switch name="What is counted" sides={MEASURES} words={SCORE_MEASURE_WORDS} value={measure} onPick={pick(setMeasure)} phone={phone} />
            <Switch name="How far back" sides={SPANS} words={SCORE_SPAN_WORDS} value={span} onPick={pick(setSpan)} phone={phone} />
          </div>
          {measure === 'jobs' ? <p style={{ ...foot, margin: '0 0 0.4rem' }}>{COMMERCIAL_NOTE}</p> : null}

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 0.6rem' }} role="group" aria-label="City">
            <button type="button" aria-pressed={city == null} onClick={() => pick(setCity)(null)} style={chipStyle(city == null, phone)}>
              All five cities{view.all.ours ? <b> #{view.all.ours.place}</b> : null}
            </button>
            {view.cities.map((c) =>
              c.named ? (
                <button key={c.city} type="button" aria-pressed={city === c.city} onClick={() => pick(setCity)(c.city)} style={chipStyle(city === c.city, phone)}>
                  <span>
                    <ValueSentence text={cityChipWords(c)} />
                  </span>
                </button>
              ) : (
                <span key={c.city} style={{ ...chipStyle(false, false), color: 'var(--text-muted)' }}>
                  {cityChipWords(c)}
                </span>
              ),
            )}
          </div>

          {board.lines.length === 0 ? (
            <EmptyState
              main={measure === 'jobs' ? 'No commercial job names a plumber here.' : 'No plumbing permit names a plumber here.'}
              {...(span !== 'year'
                ? { next: { label: SCORE_SPAN_WORDS.year, onPress: () => pick(setSpan)('year') }, tail: 'looks further back.' }
                : city != null
                  ? { next: { label: 'All five cities', onPress: () => pick(setCity)(null) }, tail: 'counts every city.' }
                  : { next: { label: 'Open Permits', to: '/prospects?tab=permits' }, tail: 'shows what the morning read has brought.' })}
            />
          ) : (
            <>
              {phone && list.shown.some((l) => l.mostFor) ? (
                <button type="button" aria-expanded={showBuilders} onClick={() => setShowBuilders((v) => !v)} style={{ minHeight: 44, fontFamily: 'inherit', fontSize: '0.8125rem', color: 'var(--text-link)', border: 0, background: 'transparent', padding: 0 }}>
                  {showBuilders ? 'Hide top builders' : 'Show top builders'}
                </button>
              ) : null}
              <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.84rem', background: 'var(--surface)', border: '1px solid var(--border)' }} data-testid="scoreboard-list">
                <thead>
                  <tr>
                    <th style={{ ...head, ...tight, width: phone ? 38 : 52 }}>Place</th>
                    <th style={{ ...head, ...tight }}>Plumber</th>
                    <th style={{ ...head, ...tight, textAlign: 'right' }}>{countHead}</th>
                    <th style={{ ...head, ...tight }}>Share</th>
                    {moved ? <th style={head}>Moved</th> : null}
                    {phone ? null : <th style={head}>Plumbs most for</th>}
                  </tr>
                </thead>
                <tbody>
                  {list.shown.map((l) => {
                    const mine: CSSProperties = l.ours ? { background: 'var(--bg-green-tint)', fontWeight: 700 } : {}
                    const went = moved ? movedCell(placesMoved(l.place, months.lastMonthPlaces[l.key])) : null
                    return (
                      <tr key={l.key} data-ours={l.ours ? 'yes' : undefined}>
                        <td style={{ ...cell, ...tight, ...mine, fontWeight: 800, color: l.ours ? 'var(--text-green-700)' : undefined }}>#{l.place}</td>
                        <td style={{ ...cell, ...tight, ...mine, overflowWrap: 'anywhere' }}>{l.name}{phone && showBuilders && l.mostFor ? <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400 }}>Most for {l.mostFor}</div> : null}</td>
                        <td style={{ ...cell, ...tight, ...mine, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{l.count.toLocaleString('en-US')}</td>
                        <td style={{ ...cell, ...tight, ...mine, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          <span
                            aria-hidden="true"
                            style={{ display: 'inline-block', height: 9, borderRadius: 4, verticalAlign: 'middle', marginRight: 6, background: l.ours ? '#15803d' : 'var(--border-400)', width: Math.max(3, Math.round((barWidth * l.count) / (first?.count || 1))) }}
                          />
                          {shareWords(l.share)}
                        </td>
                        {went ? (
                          <td style={{ ...cell, ...mine, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: MOVED_COLOR[went.tone] }} title={went.name} data-moved={went.tone}>
                            <span role="img" aria-label={went.name}>
                              {went.words}
                            </span>
                          </td>
                        ) : null}
                        {phone ? null : <td style={{ ...cell, ...mine, fontSize: '0.8rem', fontWeight: l.ours ? 700 : 400, overflowWrap: 'anywhere' }}>{l.mostFor ?? <span style={{ color: 'var(--text-muted)' }}>·</span>}</td>}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {list.press ? (
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpen((v) => !v)}
                  style={{ fontFamily: 'inherit', fontSize: '0.8rem', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-base)', borderRadius: 7, padding: phone ? '0 14px' : '5px 12px', minHeight: phone ? 44 : undefined, cursor: 'pointer', marginTop: 8 }}
                  data-testid="scoreboard-below"
                >
                  {list.press}
                </button>
              ) : null}
            </>
          )}

          <p style={{ ...foot, marginTop: '0.7rem' }} data-testid="scoreboard-counted">
            <ValueSentence text={countedWords({ measure, total: board.total, cities: SCORE_CITIES.length, city })} />
          </p>
          {leftOut ? (
            <p style={foot} data-testid="scoreboard-left-out">
              <ValueSentence text={leftOut} />
            </p>
          ) : null}
          {unnamed ? <p style={foot}>{unnamed}</p> : null}
          {reach ? <p style={foot}>{reach}</p> : null}
          <p style={foot} data-testid="scoreboard-our-names">
            <ValueSentence text={ourNamesWords(board.ourNames)} />{' '}
            <Link to={OUR_NAMES_DOOR} style={{ color: 'var(--text-link)' }}>
              Settings → Company
            </Link>{' '}
            holds the names that are us.
          </p>
        </>
      )}
    </div>
  )
}
