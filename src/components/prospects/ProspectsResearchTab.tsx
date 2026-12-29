import { clearSkim, type SkimFilters } from '../../lib/research/permitSkimFilters'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../EmptyState'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { useToastContext } from '../../contexts/ToastContext'
import { formatErrorMessage } from '../../utils/errorHandling'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import {
  DEFAULT_RESEARCH_CITY,
  DEFAULT_VALUE_FLOOR,
  RESEARCH_CITIES,
  RESEARCH_SHOWING_WORDS,
  RESEARCH_WINDOWS,
  VALUE_FLOORS,
  VERDICT_WORDS,
  contactKeys,
  hintFor,
  lastLookedKey,
  leadDoor,
  leadMadeWords,
  pursuedLeadIds,
  type PermitLeadDeck,
  lensCounts,
  mapsDoor,
  newSinceLooked,
  plumberTally,
  plumberWords,
  plumbingOnFile,
  pulledAtWords,
  pulledWords,
  rowLens,
  rowsAboveFloor,
  rowsShowing,
  shortDay,
  windowSinceYmd,
  windowWords,
  workWords,
  type ContactHistory,
  type Hint,
  type LeadFacts,
  type ResearchPermitRow,
  type ResearchShowing,
  type ResearchWindow,
  type ValueFloor,
  valueFloorWords,
} from '../../lib/research/permitResearch'
import { approachFromPermit, loadContactHistory, loadLeadDecks, loadLatestPull, loadResearchPermits, loadResearchers, pullPermitsNow, putBackPermit, recordVerdict, type LatestPull } from '../../lib/research/permitResearchIo'
import { PermitDecideSheet, type PermitDecision } from './PermitDecideSheet'
import { ResearchMapCard } from './ResearchMapCard'
import { PermitFindPanel } from './PermitFindPanel'
import { WhoPulledItSheet } from './WhoPulledItSheet'
import { PermitBuildingSheet } from './PermitBuildingSheet'
import { PermitSkimDeck, type AnsweredPatch, type Researcher } from './PermitSkimDeck'
import { PermitSheetPanel } from './PermitSheetPanel'
import { PermitPlaceList } from './PermitPlaceList'
import { PermitCloseOutSheet, type PermitCloseOut } from './PermitCloseOutSheet'
import { PermitBuilders } from './PermitBuilders'
import { PermitMarket } from './PermitMarket'
import { PermitCountStrip } from './PermitCountStrip'
import { usePermitCityQuiet } from '../../hooks/usePermitCityQuiet'
import { cityPickerTitle, cityPickerWords, isQuiet } from '../../lib/research/permitQuiet'
import { EVERY_CITY, everyCityWords } from '../../lib/research/builderShare'
import { keepFromPassedReason } from '../../lib/research/permitHistory'
import { readLastCity, writeLastCity } from '../../lib/research/permitCityDoors'
import { permitsLinkForView, permitsLinkSheetOpen, permitsLinkViewOf, permitsLinkWithBuilder, permitsLinkWithSheet, permitsViewAsked, readPermitsLink } from '../../lib/research/permitsLink'
import { secondLookCount, secondLookSegmentWords, showsSecondLookSegment } from '../../lib/research/permitSecondLook'
import { notPursuingVerdict, placeCounts, pursueReason, stripCounts, type SkimLive } from '../../lib/research/permitBuilders'
import { GoogleSearchPress } from './GoogleSearchPress'
import { googleAsksForContact } from '../../lib/research/permitPublic'
import { useIsMobile } from '../../hooks/useIsMobile'
import { LIT_PRESSED, useLitPillInView } from '../../hooks/useLitPillInView'

/**
 * Research (punch list #292): the permit ledger under Prospects. A city's building permits and
 * applications, newest first, each with who pulled it and whether a plumbing permit already names
 * a plumber; one Decide press per row opens the sheet. The Pulled line says when the feed was
 * last read and what is new since this reader last looked.
 */
const selectStyle: CSSProperties = { border: '1px solid var(--border)', borderRadius: 8, padding: '7px 10px', font: 'inherit', fontSize: '0.8125rem', background: 'var(--surface)', color: 'var(--text)', minHeight: 36 }
const thStyle: CSSProperties = { textAlign: 'left', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, padding: '8px 10px', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }
const tdStyle: CSSProperties = { padding: '10px', borderBottom: '1px solid var(--border)', verticalAlign: 'top', fontSize: '0.875rem' }
const mutedStyle: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.78rem' }
const chipStyle = (tone: 'green' | 'grey' | 'blue' | 'amber'): CSSProperties => ({
  display: 'inline-block',
  borderRadius: 999,
  padding: '2px 9px',
  fontSize: '0.75rem',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  background: tone === 'green' ? 'var(--bg-green-tint)' : tone === 'blue' ? 'var(--bg-blue-tint)' : tone === 'amber' ? 'var(--bg-amber-tint)' : 'var(--bg-200)',
  color: tone === 'green' ? 'var(--text-green-700)' : tone === 'blue' ? 'var(--text-blue-800)' : tone === 'amber' ? 'var(--text-amber-800)' : 'var(--text-700)',
})

function readLastLooked(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function writeLastLooked(key: string, ymd: string): void {
  try {
    localStorage.setItem(key, ymd)
  } catch {
    // The mark is a convenience; a browser that refuses storage just counts the window.
  }
}

/** The hint under who pulled it: one word with its reason on hover. */
export function HintChip({ hint }: { hint: Hint }) {
  const tone = hint.tone === 'warm' ? 'amber' : hint.tone === 'new' ? 'blue' : 'grey'
  return (
    <span style={chipStyle(tone)} title={hint.detail}>
      {hint.word}
    </span>
  )
}

/**
 * `step` is the Prospects step the tab is drawn as (punch list #450): Identify shows the views that find a permit,
 * Decide the three places an answered one sits. The tab remounts the view when the step changes, so it opens on
 * that step's first view. With no step the strip shows every view, as it did before the steps.
 */
type ResearchProps = { authUserId: string; step?: 'identify' | 'decide' }
export function ProspectsResearchTab(props: ResearchProps) {
  const [skimFilters, setSkimFilters] = useState<SkimFilters>(clearSkim)
  const [floor, setFloor] = useState<ValueFloor>(DEFAULT_VALUE_FLOOR)
  return <ResearchView key={props.step} {...props} skimFilters={skimFilters} setSkimFilters={setSkimFilters} floor={floor} setFloor={setFloor} />
}

function ResearchView({ authUserId, step, skimFilters, setSkimFilters, floor, setFloor }: ResearchProps & {
  skimFilters: SkimFilters
  setSkimFilters: (filters: SkimFilters) => void
  floor: ValueFloor
  setFloor: (value: ValueFloor) => void
}) {
  const { showToast } = useToastContext()
  const isMobile = useIsMobile()
  // Skim is step one and where the tab opens; Kept, Pursuing and Closed are where an answered permit sits;
  // the ledger and the map are the wide view of a window of the same rows.
  // Builders rides the address (punch list #307): the Needs you line *names on permits look like a customer* opens on it.
  // Market rides it too (punch list #405), so a reload and a link come back to it.
  const [searchParams, setSearchParams] = useSearchParams()
  const [door] = useState(() => readPermitsLink(searchParams))
  const [view, setView] = useState<'skim' | 'kept' | 'pursuing' | 'closed' | 'second' | 'find' | 'builders' | 'market' | 'ledger' | 'map'>(door.builders ? 'builders' : door.market ? 'market' : (door.place ?? (step === 'decide' ? 'kept' : 'skim')))
  // The sheet of what we want rides the address too (punch list #464, step 2): the Overview's press opens the skim with it open.
  const sheetOpen = permitsLinkSheetOpen(searchParams)
  const wide = view === 'ledger' || view === 'map'
  // A deck is open: the skim, or the second look at what someone else passed.
  const onDeck = view === 'skim' || view === 'second'
  const phoneSkim = isMobile && onDeck
  // Every permit the feed has brought, with no window: the deck, the step strip and the three lists read these.
  const [allRows, setAllRows] = useState<ResearchPermitRow[]>([])
  const [allLoading, setAllLoading] = useState(true)
  const [allError, setAllError] = useState<string | null>(null)
  const [researchers, setResearchers] = useState<Researcher[]>([])
  const [digRow, setDigRow] = useState<ResearchPermitRow | null>(null)
  const [closing, setClosing] = useState<{ mode: 'pursue' | 'not_pursuing'; row: ResearchPermitRow } | null>(null)
  const [closeError, setCloseError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [countKey, setCountKey] = useState(0)
  // The deck each pursued permit's lead sits on, for its door: Customers for a general contractor, Jobs to GC for the rest.
  const [leadDecks, setLeadDecks] = useState<Record<string, PermitLeadDeck>>({})
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [history, setHistory] = useState<Map<string, ContactHistory>>(new Map())
  const todayYmd = todayYmdInAppTz()
  // The city on screen, remembered by this browser: an office that works Austin opens on Austin.
  const [city, setCityState] = useState<string>(() => door.city ?? readLastCity(DEFAULT_RESEARCH_CITY))
  // A city the address named is the city on screen now, so the browser remembers it as it does a picked one.
  useEffect(() => {
    if (door.city) writeLastCity(door.city)
  }, [door.city])
  const setCity = (next: string) => {
    writeLastCity(next)
    setCityState(next)
  }
  // Builders reads every city at once (punch list #465, call 4): a company's whole book is the point. It is the
  // picker's first choice on that view, and the one the list opens on unless the address asked for a city, or for
  // the **Looks like a customer** chip, which is one city's.
  const [buildersEveryCity, setBuildersEveryCity] = useState<boolean>(() => !door.city && !door.looks)
  // The address this tab last read or wrote. One that differs was moved from outside the view's own presses:
  // a link pressed inside the tab, or the browser's Back (finding 870).
  const addressSeen = useRef(searchParams.toString())
  const home = step === 'decide' ? 'kept' : 'skim'
  useEffect(() => {
    const now = searchParams.toString()
    if (now !== addressSeen.current) {
      addressSeen.current = now
      // The address moved under the open tab: the view follows it, as it would on opening there.
      const link = readPermitsLink(searchParams)
      if (link.city) {
        writeLastCity(link.city)
        setCityState(link.city)
      }
      // The chip and a named city are one city's, so the list leaves *All five cities* for it.
      if (link.builders && (link.city || link.looks)) setBuildersEveryCity(false)
      const asked = permitsViewAsked(link, view, home)
      if (asked !== view) {
        setView(asked)
        return
      }
    }
    const next = permitsLinkForView(searchParams, permitsLinkViewOf(view))
    if (next.toString() !== now) {
      addressSeen.current = next.toString()
      setSearchParams(next, { replace: true })
    }
  }, [view, home, searchParams, setSearchParams])
  // A company's profile covers every city (call 4), so the list behind it reads them all while one is open.
  const profileOpen = readPermitsLink(searchParams).builder != null
  const buildersOfEveryCity = (buildersEveryCity || profileOpen) && view === 'builders'
  const [windowDays, setWindowDays] = useState<ResearchWindow>(30)
  const [residential, setResidential] = useState(false)
  const [showing, setShowing] = useState<ResearchShowing>('waiting')
  const [rows, setRows] = useState<ResearchPermitRow[]>([])
  const [pull, setPull] = useState<LatestPull>({ ranAt: null, error: null })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastLooked] = useState<string | null>(() => readLastLooked(lastLookedKey(authUserId, DEFAULT_RESEARCH_CITY)))
  const [deciding, setDeciding] = useState<ResearchPermitRow | null>(null)
  const [whoRow, setWhoRow] = useState<ResearchPermitRow | null>(null)
  const [siteRow, setSiteRow] = useState<ResearchPermitRow | null>(null)
  const [leadFacts, setLeadFacts] = useState<LeadFacts>({})
  const [startVerdict, setStartVerdict] = useState<'approach' | null>(null)
  const [saving, setSaving] = useState(false)
  const [decideError, setDecideError] = useState<string | null>(null)
  const [pulling, setPulling] = useState(false)
  // The picker's marks (v2.7880): each city's newest permit day, and the city that has gone quiet. They wait for the lists, as the count does.
  const [quietKey, setQuietKey] = useState(0)
  const quietByCity = usePermitCityQuiet(!allLoading, todayYmd, quietKey)
  const cityIsQuiet = isQuiet(quietByCity[city])
  const quietSelect: CSSProperties = cityIsQuiet ? { border: '1px solid var(--border-amber)', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' } : {}
  const cityOptionStyle: CSSProperties = { background: 'var(--surface)', color: 'var(--text)' }

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [list, latest] = await Promise.all([loadResearchPermits(city, windowSinceYmd(todayYmd, windowDays), residential), loadLatestPull(city)])
      setRows(list)
      setPull(latest)
      writeLastLooked(lastLookedKey(authUserId, city), todayYmd)
      // The hint: our bid history with every name on the list, one read, fail-soft (the ledger stands without it).
      try {
        setHistory(await loadContactHistory(list.flatMap((r) => contactKeys(r.contact))))
      } catch {
        setHistory(new Map())
      }
    } catch (e) {
      setError(formatErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [city, windowDays, residential, todayYmd, authUserId])

  // The ledger's rows are a heavy read, and so is the every-permit read below. Run together they
  // crowd each other past the database's time limit, so the ledger reads only where it is drawn
  // (Ledger and Map), and the line that says when the feed was pulled reads on its own, lightly.
  const loadPull = useCallback(async () => {
    try {
      setPull(await loadLatestPull(city))
    } catch {
      // The Pulled line stands empty; the lists do not wait on it.
    }
  }, [city])
  useEffect(() => {
    void loadPull()
  }, [loadPull])
  useEffect(() => {
    if (wide) void load()
  }, [load, wide])

  const loadAll = useCallback(async () => {
    setAllError(null)
    try {
      setAllRows(await loadResearchPermits(city, '2000-01-01', false))
    } catch (e) {
      setAllError(formatErrorMessage(e))
    } finally {
      setAllLoading(false)
    }
  }, [city])
  useEffect(() => {
    void loadAll()
  }, [loadAll])
  // The lead each pursued permit made, asked once per lead for the deck its door opens on. A read that fails leaves the door on Jobs to GC.
  const leadIds = useMemo(() => pursuedLeadIds([...allRows, ...rows]), [allRows, rows])
  useEffect(() => {
    const unread = leadIds.filter((id) => !(id in leadDecks))
    if (unread.length === 0) return
    let live = true
    loadLeadDecks(unread)
      .then((decks) => {
        if (live) setLeadDecks((prev) => ({ ...prev, ...decks }))
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [leadIds, leadDecks])
  /** After a write: the every-permit read, then the ledger's where it is on screen. One at a time. */
  const reloadLists = async () => {
    await loadAll()
    if (wide) await load()
  }
  useEffect(() => {
    let live = true
    void loadResearchers().then((list) => live && setResearchers(list))
    return () => {
      live = false
    }
  }, [])

  const places = useMemo(() => placeCounts(allRows, floor), [allRows, floor])
  // The strip is the one count on the page: while the skim is open it reads the deck's own number and held answer.
  const [skimLive, setSkimLive] = useState<SkimLive | null>(null)
  const strip = useMemo(() => stripCounts(places, onDeck ? skimLive : null), [places, onDeck, skimLive])
  // What someone else passed and nobody has looked at twice. The open deck's own number while it is open.
  const secondLeft = useMemo(() => (view === 'second' && skimLive?.mode === 'second' ? skimLive.left : secondLookCount(allRows, floor, authUserId)), [view, skimLive, allRows, floor, authUserId])
  // What someone else passed rides on Skim as a grey segment to its right: a phone shows it without a scroll.
  const secondJoined = !allLoading && showsSecondLookSegment(secondLeft, view === 'second')
  // On a phone the strip scrolls sideways. The lit step comes into view when the tab opens on it and when it changes (v2.7902).
  const stepRowRef = useRef<HTMLDivElement>(null)
  useLitPillInView(stepRowRef, [view, isMobile, phoneSkim, allLoading, secondJoined, city].join(':'), LIT_PRESSED)
  /** An answer was written: the row reads it at once, so the strip and the lists do not wait on a reload. */
  const patchRow = useCallback(
    (permitId: string, patch: AnsweredPatch) => {
      const me = researchers.find((r) => r.id === authUserId)?.name ?? null
      setAllRows((prev) => prev.map((r) => (r.id === permitId ? { ...r, ...patch, verdict_by_name: me ?? r.verdict_by_name ?? 'you' } : r)))
      setCountKey((k) => k + 1)
    },
    [researchers, authUserId],
  )

  /** A row's own write: its presses rest while it runs, a failure says why, and the rows read again after. */
  const runOn = async (row: ResearchPermitRow, doing: () => Promise<void>, done: string) => {
    setBusyId(row.id)
    try {
      await doing()
      showToast(done, 'success')
      await loadAll()
      setCountKey((k) => k + 1)
    } catch (e) {
      showToast(formatErrorMessage(e), 'error')
    } finally {
      setBusyId(null)
    }
  }
  const handTo = (row: ResearchPermitRow, userId: string | null) => {
    const name = researchers.find((r) => r.id === userId)?.name ?? null
    void runOn(row, () => recordVerdict({ permitId: row.id, verdict: 'look', reason: name ? `Handed to ${name}.` : 'Handed to nobody yet.', lookAgainOn: row.verdict_look_again_on, prospectId: null, userId: authUserId, forUserId: userId }), name ? `${row.address ?? row.permit_number} is ${name}’s to follow up.` : `${row.address ?? row.permit_number} is nobody’s yet.`)
  }
  const putBack = (row: ResearchPermitRow) => {
    void runOn(row, () => putBackPermit(row.id, authUserId), `${row.address ?? row.permit_number} is back on the skim.`)
  }
  /** A closed permit goes to Kept, by anyone. The words say whose answer it overturned, for the history. */
  const keepFromPassed = (row: ResearchPermitRow) => {
    void runOn(row, () => recordVerdict({ permitId: row.id, verdict: 'look', reason: keepFromPassedReason(row), lookAgainOn: null, prospectId: null, userId: authUserId }), `${row.address ?? row.permit_number} is marked to investigate.`)
  }
  const closeOut = async (row: ResearchPermitRow, out: PermitCloseOut) => {
    setSaving(true)
    setCloseError(null)
    try {
      if (out.kind === 'pursue') {
        const lead = await approachFromPermit(row, out.role, authUserId, {})
        setLeadDecks((prev) => ({ ...prev, [lead.prospectId]: lead.deck }))
        await recordVerdict({ permitId: row.id, verdict: 'approach', reason: pursueReason(out.pursueFor), lookAgainOn: null, prospectId: lead.prospectId, userId: authUserId, pursueFor: out.pursueFor, forUserId: out.forUserId })
        showToast(leadMadeWords(lead), 'success')
      } else {
        const v = notPursuingVerdict(out.code)
        await recordVerdict({ permitId: row.id, verdict: 'not_for_us', reason: v.reason, lookAgainOn: null, prospectId: null, userId: authUserId, reasonCode: v.reasonCode })
        showToast(`${row.address ?? row.permit_number} is closed. ${v.reason}`, 'success')
      }
      setClosing(null)
      setDigRow(null)
      await loadAll()
      setCountKey((k) => k + 1)
    } catch (e) {
      setCloseError(formatErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const sized = useMemo(() => rowsAboveFloor(rows, floor), [rows, floor])
  const counts = useMemo(() => lensCounts(sized), [sized])
  const visible = useMemo(() => rowsShowing(sized, showing), [sized, showing])
  const line = pulledWords({ ranAt: pull.ranAt, error: pull.error, newCount: newSinceLooked(sized, lastLooked), lastLookedYmd: lastLooked, counts })
  const tally = useMemo(() => (showing === 'taken' || showing === 'all' ? plumberTally(sized) : []), [sized, showing])
  const selected = useMemo(() => visible.find((r) => r.id === selectedId) ?? null, [visible, selectedId])
  const openDecide = (row: ResearchPermitRow, facts: LeadFacts = {}, start: 'approach' | null = null) => {
    setDecideError(null)
    setLeadFacts(facts)
    setStartVerdict(start)
    setDeciding(row)
  }
  const namePress: CSSProperties = { background: 'transparent', border: 0, padding: 0, font: 'inherit', fontSize: 'inherit', color: 'var(--text-link)', textAlign: 'left', cursor: 'pointer' }

  const decide = async (row: ResearchPermitRow, d: PermitDecision) => {
    setSaving(true)
    setDecideError(null)
    try {
      let prospectId: string | null = null
      if (d.verdict === 'approach') {
        const lead = await approachFromPermit(row, d.role, authUserId, leadFacts)
        prospectId = lead.prospectId
        setLeadDecks((prev) => ({ ...prev, [lead.prospectId]: lead.deck }))
        showToast(leadMadeWords(lead), 'success')
      }
      await recordVerdict({ permitId: row.id, verdict: d.verdict, reason: d.reason, lookAgainOn: d.lookAgainOn, prospectId, userId: authUserId })
      setDeciding(null)
      await reloadLists()
      setCountKey((k) => k + 1)
    } catch (e) {
      setDecideError(formatErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const pullNow = async () => {
    setPulling(true)
    try {
      const out = await pullPermitsNow(city)
      const kept = out.feeds.reduce((n, f) => n + f.kept, 0)
      const stopped = out.feeds.find((f) => f.error)
      showToast(stopped ? `The pull kept ${kept} rows and stopped on ${stopped.source}: ${stopped.error}` : `Pulled ${kept} rows from the feed.`, stopped ? 'warning' : 'success')
      void loadPull()
      await reloadLists()
      setQuietKey((k) => k + 1)
    } catch (e) {
      showToast(formatErrorMessage(e), 'error')
    } finally {
      setPulling(false)
    }
  }

  const emptyState = () => {
    if (rows.length === 0) {
      if (!pull.ranAt) return <EmptyState {...emptyWordsWithPress(emptyWords({ kind: 'make', noun: 'permits', control: 'Pull now' }), { onPress: () => void pullNow() })} />
      return <EmptyState {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'permits', query: '' }), { onPress: () => { setWindowDays(90); setResidential(true); setFloor(0) } })} />
    }
    if (showing === 'waiting') return <EmptyState main="Nothing waiting on a skim." tail={`${counts.taken} have a plumber, ${counts.approach} pursuing.`} />
    return <EmptyState {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'permits', query: '' }), { onPress: () => setShowing('all') })} />
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      {/* On a phone the skim is the card: the filters and Pull now wait on the ledger, so the card starts near the top. */}
      <div style={{ display: phoneSkim ? 'none' : 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 600, fontSize: '1rem' }}>Permits</span>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>City</span>
          <select
            aria-label="City"
            title={buildersOfEveryCity ? 'Builders reads every city at once. Pick a city to see it alone.' : cityPickerTitle(city, quietByCity[city], todayYmd)}
            value={buildersOfEveryCity ? EVERY_CITY : city}
            onChange={(e) => {
              const picked = e.target.value
              setBuildersEveryCity(picked === EVERY_CITY)
              if (picked !== EVERY_CITY) {
                setCity(picked)
                // A city picked over a profile goes back to that city's list.
                if (profileOpen) setSearchParams(permitsLinkWithBuilder(searchParams, null), { replace: true })
              }
            }}
            style={buildersOfEveryCity ? selectStyle : { ...selectStyle, ...quietSelect }}
          >
            {view === 'builders' && (
              <option value={EVERY_CITY} style={cityOptionStyle}>
                {everyCityWords(RESEARCH_CITIES.length)}
              </option>
            )}
            {RESEARCH_CITIES.map((c) => (
              <option key={c} value={c} style={cityOptionStyle}>
                {cityPickerWords(c, quietByCity[c], todayYmd)}
              </option>
            ))}
          </select>
        </label>
        {wide && (
          <>
        <select aria-label="Filed window" value={windowDays} onChange={(e) => setWindowDays(Number(e.target.value) as ResearchWindow)} style={selectStyle}>
          {RESEARCH_WINDOWS.map((d) => (
            <option key={d} value={d}>
              {windowWords(d)}
            </option>
          ))}
        </select>
        <select aria-label="Showing" value={showing} onChange={(e) => setShowing(e.target.value as ResearchShowing)} style={selectStyle}>
          {(Object.keys(RESEARCH_SHOWING_WORDS) as ResearchShowing[]).map((s) => (
            <option key={s} value={s}>
              {RESEARCH_SHOWING_WORDS[s]}
            </option>
          ))}
        </select>
          </>
        )}
        <select aria-label="Declared value" value={floor} onChange={(e) => setFloor(Number(e.target.value) as ValueFloor)} style={selectStyle}>
          {VALUE_FLOORS.map((f) => (
            <option key={f} value={f}>
              {valueFloorWords(f)}
            </option>
          ))}
        </select>
        {wide && (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8125rem', color: 'var(--text)' }}>
            <input type="checkbox" checked={residential} onChange={(e) => setResidential(e.target.checked)} />
            Include houses
          </label>
        )}
        <span style={{ flex: '1 1 auto' }} />
        <button
          type="button"
          onClick={() => void pullNow()}
          aria-disabled={pulling}
          style={{ background: pulling ? DEAD_PRESS_FILL : 'var(--surface)', color: pulling ? DEAD_PRESS_TEXT : 'var(--text)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 12px', fontSize: '0.8125rem', minHeight: 36, cursor: pulling ? 'default' : 'pointer' }}
        >
          {pulling ? 'Pulling…' : 'Pull now'}
        </button>
      </div>

      <div ref={stepRowRef} role="group" aria-label="Where the permits are" style={{ display: 'flex', gap: 6, flexWrap: isMobile ? 'nowrap' : 'wrap', overflowX: isMobile ? 'auto' : undefined, WebkitOverflowScrolling: 'touch', alignItems: 'center', paddingBottom: isMobile ? 2 : 0 }}>
        {/* Find a permit: first on the strip, so a phone shows it without a scroll. */}
        {step !== 'decide' && <button
          type="button"
          aria-label="Find a permit"
          aria-pressed={view === 'find'}
          title="Find a permit on any list, in any city"
          onClick={() => setView('find')}
          style={{ background: view === 'find' ? 'var(--text-strong)' : 'var(--bg-200)', color: view === 'find' ? 'var(--surface)' : 'var(--text-strong)', border: 0, borderRadius: 999, width: 36, height: 36, minHeight: 36, padding: 0, cursor: 'pointer', flex: '0 0 auto', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M16.5 16.5 21 21" />
          </svg>
        </button>}
        {/* On a phone a deck hides the filter row, so the city rides on the strip as a chip. */}
        {phoneSkim && (
          <select aria-label="City" value={city} onChange={(e) => setCity(e.target.value)} style={{ background: cityIsQuiet ? 'var(--bg-amber-tint)' : 'var(--bg-200)', color: cityIsQuiet ? 'var(--text-amber-800)' : 'var(--text-strong)', border: 0, borderRadius: 999, padding: '6px 8px', fontSize: '0.8125rem', minHeight: 36, flex: '0 0 auto', maxWidth: cityIsQuiet ? 260 : 150 }}>
            {RESEARCH_CITIES.map((c) => (
              <option key={c} value={c} style={cityOptionStyle}>
                {cityPickerWords(c, quietByCity[c], todayYmd, true)}
              </option>
            ))}
          </select>
        )}
        {(
          [
            { v: 'skim', words: 'Skim', n: strip.skim },
            { v: 'kept', words: 'Investigating', n: strip.kept },
            { v: 'pursuing', words: 'Pursuing', n: strip.pursuing },
            { v: 'closed', words: 'Closed', n: strip.closed },
            { v: 'builders', words: 'Builders', n: null },
            { v: 'market', words: 'Market', n: null },
            { v: 'ledger', words: 'Ledger', n: null },
            { v: 'map', words: 'Map', n: null },
          ] as const
        ).filter((s) => !step || (s.v === 'kept' || s.v === 'pursuing' || s.v === 'closed') === (step === 'decide')).map((step) => {
          const on = view === step.v
          const joined = step.v === 'skim' && secondJoined
          const chip = (
            <button
              key={step.v}
              type="button"
              aria-pressed={on}
              onClick={() => {
                // The ledger and the map read their rows when they open (the effect on `wide`), so an answer given since shows.
                setView(step.v)
              }}
              style={{ background: on ? 'var(--text-strong)' : 'var(--bg-200)', color: on ? 'var(--surface)' : 'var(--text-strong)', border: 0, borderRadius: 999, padding: '6px 12px', fontSize: '0.8125rem', fontWeight: on ? 600 : 400, minHeight: 36, cursor: 'pointer', whiteSpace: 'nowrap', flex: '0 0 auto', marginLeft: step.v === 'ledger' && !isMobile ? 'auto' : undefined, ...(joined ? { borderRadius: '999px 0 0 999px', paddingRight: 10 } : null) }}
            >
              {step.words}
              {step.n != null && !allLoading ? ` ${step.n}` : ''}
            </button>
          )
          if (!joined) return chip
          const second = secondLookSegmentWords(secondLeft)
          const secondOn = view === 'second'
          return (
            <span key="skim-and-second" style={{ display: 'inline-flex', flex: '0 0 auto' }}>
              {chip}
              <button
                type="button"
                aria-pressed={secondOn}
                aria-label={second.label}
                title="Second look: the permits someone else passed, once each"
                onClick={() => setView('second')}
                style={{ background: secondOn ? 'var(--text-strong)' : 'var(--bg-200)', color: secondOn ? 'var(--surface)' : 'var(--text-700)', border: 0, borderLeft: '1px solid var(--border)', borderRadius: '0 999px 999px 0', padding: '6px 12px 6px 10px', fontSize: '0.8125rem', fontWeight: secondOn ? 600 : 400, minHeight: 36, cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                {second.words}
              </button>
            </span>
          )
        })}
      </div>

      {!phoneSkim && <div style={mutedStyle}>{wide ? (loading ? 'Reading the permits…' : line) : pulledAtWords(pull)}</div>}

      {wide && error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', color: 'var(--text-red-700, var(--text-red-700))', fontSize: '0.875rem' }}>
          <span>{error}</span>
          <button type="button" onClick={() => void load()} style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: '0.8125rem', cursor: 'pointer' }}>
            Retry
          </button>
        </div>
      )}

      {wide && tally.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', fontSize: '0.8125rem', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px', background: 'var(--surface)' }}>
          <strong>Who wins what in {city}, this window</strong> <span style={mutedStyle}>· the plumbers named on a permit, not the applicants who pulled their own:</span>
          {tally.map((t) => (
            <span key={t.plumber} style={chipStyle('grey')}>
              {t.plumber} · {t.jobs}
            </span>
          ))}
        </div>
      )}

      {onDeck && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            aria-expanded={sheetOpen}
            onClick={() => setSearchParams(permitsLinkWithSheet(searchParams, !sheetOpen), { replace: true })}
            title={sheetOpen ? 'Close the sheet' : 'The sheet every permit is read against'}
            style={{ alignSelf: 'flex-start', background: 'none', border: 'none', padding: 0, color: 'inherit', fontFamily: 'inherit', fontSize: '0.875rem', textDecoration: 'underline', cursor: 'pointer', minHeight: isMobile ? 44 : undefined }}
          >
            {sheetOpen ? 'Hide What we want' : 'What we want'}
          </button>
          {sheetOpen && <PermitSheetPanel userId={authUserId} isMobile={isMobile} todayYmd={todayYmd} nameOf={(id) => researchers.find((r) => r.id === id)?.name ?? null} />}
        </div>
      )}

      {view === 'kept' && step === 'decide' && <button type="button" style={{ minHeight: 44 }} onClick={() => setView('skim')}>Back to Skim</button>}
      {view === 'skim' && (
        <PermitSkimDeck choices={{ filters: skimFilters, apply: (filters, value) => { setSkimFilters(filters); setFloor(value) } }} authUserId={authUserId} city={city} quietSince={cityIsQuiet ? (quietByCity[city]?.newestDay ?? null) : null} floor={floor} todayYmd={todayYmd} isMobile={isMobile} rows={allRows} loading={allLoading} error={allError} researchers={researchers} onReload={() => void loadAll()} onAnswered={patchRow} onDigIn={() => setView('kept')} onLive={setSkimLive} onSecondLook={() => setView('second')} />
      )}
      {view === 'second' && (
        <PermitSkimDeck key="second" mode="second" authUserId={authUserId} city={city} floor={floor} todayYmd={todayYmd} isMobile={isMobile} rows={allRows} loading={allLoading} error={allError} researchers={researchers} onReload={() => void loadAll()} onAnswered={patchRow} onDigIn={() => setView('kept')} onLive={setSkimLive} />
      )}

      {view === 'find' && <PermitFindPanel city={city} cityRows={allRows} cityLoading={allLoading} refreshKey={countKey} busyId={busyId} onOpen={setDigRow} onKeep={keepFromPassed} onPutBack={putBack} />}

      {(view === 'kept' || view === 'pursuing' || view === 'closed') &&
        (allError ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', color: 'var(--text-red-700)', fontSize: '0.875rem' }}>
            <span>{allError}</span>
            <button type="button" onClick={() => void loadAll()} style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: '0.8125rem', cursor: 'pointer' }}>
              Retry
            </button>
          </div>
        ) : allLoading ? (
          <div style={mutedStyle}>Reading the permits…</div>
        ) : (
          <PermitPlaceList place={view} rows={allRows} floor={floor} me={authUserId} todayYmd={todayYmd} researchers={researchers} busyId={busyId} onOpen={setDigRow} onHandTo={handTo} onPutBack={putBack} onKeep={keepFromPassed} onSkim={() => setView('skim')} onInvestigating={() => setView('kept')} isMobile={isMobile} leadDecks={leadDecks} />
        ))}

      {view === 'builders' && <PermitBuilders city={city} cities={buildersOfEveryCity ? RESEARCH_CITIES : undefined} authUserId={authUserId} todayYmd={todayYmd} isMobile={isMobile} onChanged={() => void loadAll()} />}

      {view === 'market' && (
        <PermitMarket
          city={city}
          authUserId={authUserId}
          todayYmd={todayYmd}
          isMobile={isMobile}
          rows={allRows}
          rowsLoading={allLoading}
          rowsError={allError}
          onRetryRows={() => {
            setAllLoading(true)
            void loadAll()
          }}
          researchers={researchers}
          onChanged={() => void loadAll()}
          onOpenPermit={setDigRow}
        />
      )}

      {/* The month's count is a third heavy read: it waits for the lists, so the card is never held up by it. */}
      {!wide && !allLoading && <PermitCountStrip city={city} todayYmd={todayYmd} refreshKey={countKey} isMobile={isMobile} />}

      {wide && !loading && !error && visible.length === 0 && emptyState()}

      {view === 'map' && visible.length > 0 && (
        <ResearchMapCard rows={visible} selectedId={selectedId} onSelect={setSelectedId} isMobile={isMobile}>
          {selected && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.875rem' }}>
              <div style={mutedStyle}>Selected pin</div>
              <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                <button type="button" onClick={() => setSiteRow(selected)} style={{ ...namePress, fontWeight: 600 }}>
                  {selected.address ?? selected.permit_number}
                </button>{' '}
                · {workWords(selected).main}
              </div>
              <div style={mutedStyle}>
                {selected.permit_number} · {selected.stage} {shortDay(selected.filed_on)} · {workWords(selected).detail}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {plumbingOnFile(selected) ? <span style={chipStyle('grey')}>{plumberWords(selected).chip} · {plumberWords(selected).under}</span> : <span style={chipStyle('green')}>no plumber yet</span>}
                {!plumbingOnFile(selected) && plumberWords(selected).under && <span style={mutedStyle}>{plumberWords(selected).under}</span>}
                <HintChip hint={hintFor(selected.contact, history)} />
              </div>
              <div>
                <strong>Pulled by</strong>{' '}
                {selected.contact ? (
                  <button type="button" onClick={() => setWhoRow(selected)} style={namePress}>
                    {selected.contact}
                  </button>
                ) : (
                  'nobody named'
                )}{' '}
                {(() => {
                  const asks = googleAsksForContact(selected.contact, selected.city)
                  return <GoogleSearchPress ask={asks.company ?? asks.person} />
                })()}
              </div>
              {selected.verdict && (
                <div style={mutedStyle}>
                  {VERDICT_WORDS[selected.verdict].chip} · {selected.verdict_by_name ?? 'someone'}, {shortDay(selected.verdict_at ? selected.verdict_at.slice(0, 10) : null)}
                  {selected.verdict_reason ? ` · “${selected.verdict_reason}”` : ''}
                </div>
              )}
              <button type="button" onClick={() => openDecide(selected)} style={{ alignSelf: 'flex-start', background: '#2563eb', color: '#ffffff', border: 0, borderRadius: 8, padding: '9px 14px', fontSize: '0.875rem', fontWeight: 600, minHeight: 40, cursor: 'pointer' }}>
                {selected.verdict ? 'Change the verdict…' : 'Decide…'}
              </button>
              {mapsDoor(selected) && (
                <a href={mapsDoor(selected) ?? '#'} target="_blank" rel="noreferrer" style={{ ...mutedStyle, color: 'var(--text-link)' }}>
                  Open in Google Maps
                </a>
              )}
            </div>
          )}
        </ResearchMapCard>
      )}

      {view === 'ledger' && visible.length > 0 && (
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 880 }}>
            <thead>
              <tr>
                <th style={thStyle}>Filed</th>
                <th style={thStyle}>Where</th>
                <th style={thStyle}>Work</th>
                <th style={thStyle}>Who pulled it</th>
                <th style={thStyle}>Plumber</th>
                <th style={{ ...thStyle, width: 300 }}>Verdict</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const work = workWords(row)
                const lens = rowLens(row)
                const maps = mapsDoor(row)
                return (
                  <tr key={row.id} style={lens === 'taken' ? { opacity: 0.75 } : undefined}>
                    <td style={tdStyle}>
                      {shortDay(row.filed_on)}
                      <br />
                      <span style={mutedStyle}>{row.stage}</span>
                    </td>
                    <td style={tdStyle}>
                      <button type="button" onClick={() => setSiteRow(row)} style={{ ...namePress, fontWeight: 700 }} title="The building: the permit as the city gave it, the property at the county, every permit on this address">
                        {row.address ?? row.permit_number}
                      </button>
                      {maps && (
                        <>
                          {' '}
                          <a href={maps} target="_blank" rel="noreferrer" style={{ ...mutedStyle, color: 'var(--text-link)' }}>
                            map
                          </a>
                        </>
                      )}
                      <br />
                      <span style={mutedStyle}>
                        {row.city}
                        {row.zip ? ` ${row.zip}` : ''} · {row.permit_number}
                      </span>
                    </td>
                    <td style={tdStyle}>
                      {work.main}
                      <br />
                      <span style={mutedStyle}>{work.detail}</span>
                    </td>
                    <td style={tdStyle}>
                      {row.contact ? (
                        <button type="button" onClick={() => setWhoRow(row)} style={namePress} title="Who pulled it: the company on Google, the owner at the county, our history, the city's record">
                          {row.contact}
                        </button>
                      ) : (
                        <span style={mutedStyle}>nobody named</span>
                      )}
                      <br />
                      <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <HintChip hint={hintFor(row.contact, history)} />
                        {(() => {
                          const asks = googleAsksForContact(row.contact, row.city)
                          return <GoogleSearchPress ask={asks.company ?? asks.person} />
                        })()}
                      </span>
                    </td>
                    <td style={tdStyle}>
                      {(() => {
                        const pw = plumberWords(row)
                        return (
                          <>
                            <span style={chipStyle(pw.kind === 'none' ? 'green' : 'grey')}>{pw.chip}</span>
                            {pw.under && (
                              <>
                                <br />
                                <span style={mutedStyle}>{pw.under}</span>
                              </>
                            )}
                          </>
                        )
                      })()}
                    </td>
                    <td style={tdStyle}>
                      {row.verdict ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span>
                            <span style={chipStyle(row.verdict === 'approach' ? 'green' : row.verdict === 'look' ? 'blue' : 'grey')}>{VERDICT_WORDS[row.verdict].chip}</span>{' '}
                            <span style={mutedStyle}>
                              · {row.verdict_by_name ?? 'someone'}, {shortDay(row.verdict_at ? row.verdict_at.slice(0, 10) : null)}
                              {row.verdict === 'look' && row.verdict_look_again_on ? ` · again ${shortDay(row.verdict_look_again_on)}` : ''}
                              {row.verdict === 'approach' && row.verdict_prospect_id ? (
                                <>
                                  {' · '}
                                  <Link to={leadDoor(row.verdict_prospect_id, leadDecks[row.verdict_prospect_id])} style={{ color: 'var(--text-link)' }}>
                                    the lead
                                  </Link>
                                </>
                              ) : null}
                            </span>
                          </span>
                          {row.verdict_reason && <span style={mutedStyle}>“{row.verdict_reason}”</span>}
                          <button type="button" onClick={() => openDecide(row)} style={{ alignSelf: 'flex-start', background: 'transparent', border: 0, padding: 0, color: 'var(--text-link)', fontSize: '0.78rem', cursor: 'pointer' }}>
                            Change
                          </button>
                        </div>
                      ) : lens === 'taken' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span>
                            <span style={chipStyle('grey')}>Has a plumber</span> <span style={mutedStyle}>· read off the feed</span>
                          </span>
                          <button type="button" onClick={() => openDecide(row)} style={{ alignSelf: 'flex-start', background: 'transparent', border: 0, padding: 0, color: 'var(--text-link)', fontSize: '0.78rem', cursor: 'pointer' }}>
                            Decide anyway
                          </button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => openDecide(row)} style={{ background: '#2563eb', color: '#ffffff', border: 0, borderRadius: 8, padding: '8px 14px', fontSize: '0.875rem', fontWeight: 600, minHeight: 36, cursor: 'pointer' }}>
                          Decide…
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <div style={mutedStyle}>
<strong>Skim</strong> shows one permit at a time, best first, with two answers: Investigate or Pass. The magnifier finds a permit on any list, in any city. The grey <strong>passed</strong> count beside it opens a second look at what someone else passed, once each. An address opens <strong>The building</strong> and a name opens <strong>Who pulled it</strong>. The round <strong>G</strong> searches Google in a new tab. On the ledger, <strong>Decide…</strong> opens one sheet with the same words: Investigate, Pass, Pursue, Has a plumber. <strong>Pursue</strong> makes a lead with <em>A permit</em> as its source: a general contractor on the Customers deck, an owner or an architect on Jobs to GC. The word under who pulled it reads our own bid history with that name and is never the verdict.
      </div>

      {digRow && !closing && !whoRow && (
        <PermitBuildingSheet
          row={digRow}
          onClose={() => setDigRow(null)}
          onDecide={() => {
            // A permit that is not kept (pursued, closed) changes its verdict on the Decide sheet, as on the ledger.
            const r = digRow
            setDigRow(null)
            openDecide(r)
          }}
          onWho={() => setWhoRow(digRow)}
          closeOut={
            digRow.verdict === 'look'
              ? {
                  onPursue: () => {
                    setCloseError(null)
                    setClosing({ mode: 'pursue', row: digRow })
                  },
                  onNotPursuing: () => {
                    setCloseError(null)
                    setClosing({ mode: 'not_pursuing', row: digRow })
                  },
                }
              : undefined
          }
        />
      )}
      {closing && <PermitCloseOutSheet mode={closing.mode} row={closing.row} me={authUserId} researchers={researchers} saving={saving} error={closeError} onDone={(out) => void closeOut(closing.row, out)} onCancel={() => !saving && setClosing(null)} />}
      {siteRow && !deciding && !whoRow && (
        <PermitBuildingSheet
          row={siteRow}
          onClose={() => setSiteRow(null)}
          onDecide={() => {
            const r = siteRow
            setSiteRow(null)
            openDecide(r)
          }}
          onWho={() => {
            const r = siteRow
            setSiteRow(null)
            setWhoRow(r)
          }}
        />
      )}
      {whoRow && !deciding && (
        <WhoPulledItSheet
          row={whoRow}
          hint={hintFor(whoRow.contact, history)}
          onClose={() => setWhoRow(null)}
          onApproach={(facts) => {
            const r = whoRow
            setWhoRow(null)
            openDecide(r, facts, 'approach')
          }}
        />
      )}
      {deciding && <PermitDecideSheet row={deciding} todayYmd={todayYmd} saving={saving} error={decideError} initialVerdict={startVerdict ?? undefined} facts={leadFacts} onDecide={(d) => void decide(deciding, d)} onCancel={() => !saving && setDeciding(null)} />}
    </div>
  )
}
