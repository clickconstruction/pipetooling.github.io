import { clearSkim, isNarrowed, matchesSkim } from '../../lib/research/permitSkimFilters'
import { PermitSkimFilters, SkimLocation, type SkimChoices } from './PermitSkimFilters'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { EmptyState } from '../EmptyState'
import { useToastContext } from '../../contexts/ToastContext'
import { useOfficeAnchorState } from '../../hooks/useOfficeAnchor'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { ParcelFacts } from '../../../supabase/functions/_shared/permitLookup'
import { contactKeys, nearbyPlumbingWords, rowsAboveFloor, type ContactHistory, type ResearchPermitRow, type ValueFloor } from '../../lib/research/permitResearch'
import { BUILDER_KIND_WORDS, builderLine, isBuilderKind, placeCounts, placeOf, skimBuilderContext, type SkimLive } from '../../lib/research/permitBuilders'
import { googleAsksForContact } from '../../lib/research/permitPublic'
import {
  PASS_REASONS,
  SKIM_HOLD_MS,
  answeredWords,
  caughtUpWords,
  digInWords,
  filedWords,
  milesWords,
  skimDeck,
  skimKeyAct,
  skimMoney,
  skimTitle,
  skimVerdict,
  type PassReasonCode,
  type SkimAnswer,
  type SkimCard,
} from '../../lib/research/permitSkim'
import { lotWords, noParcelWords, scoresMiles } from '../../lib/research/permitCityDoors'
import { cardHistory, earlierWords, type HistoryEvent } from '../../lib/research/permitHistory'
import { loadContactHistory, loadPermitHistory, lookupParcel, putBackPermit, recordVerdict } from '../../lib/research/permitResearchIo'
import { sheetReadEnded, skimInputsSettled, withAskedKeys, withHistoryRead } from '../../lib/research/skimSettled'
import { BAND_PASS_CODE, BAND_PASS_WORDS, bandHeldHeadWords, bandHeldLineWords, bandPassHeadWords, bandPassLabel, lastBandPass } from '../../lib/research/permitBandPass'
import { batchOutcomeWords } from '../../lib/batchWords'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { passedByWords, secondLookAnsweredWords, secondLookCaughtUpWords, secondLookCount, secondLookDeck, secondLookVerdict, waitsOnSecondLook } from '../../lib/research/permitSecondLook'
import { swipeAnswer, swipeIsScroll, swipeMayStart, swipeProgress } from '../../lib/research/permitLook'
import { skimCardSidePadding } from '../../lib/prospects/pagePadding'
import { GoogleSearchPress } from './GoogleSearchPress'
import { PermitSkimLook } from './PermitSkimLook'
import { PermitBuildingSheet } from './PermitBuildingSheet'
import { WhoPulledItSheet } from './WhoPulledItSheet'
import { usePermitRecordsStart } from '../../hooks/usePermitRecordsStart'
import { usePermitSheet } from '../../hooks/usePermitSheet'
import { useAnswerBarHoldsUpdatePill } from '../../hooks/useAnswerBarHoldsUpdatePill'
import { reachWords, recordsReach } from '../../lib/research/permitReach'
import { BANDS, BAND_WORDS, bandCounts, bandEmptyWords, bandLineWords, permitBand, type BandKey, type PermitBand } from '../../lib/research/permitBand'
import { noteOfRow, type NoteRow, type RunRow } from '../../lib/research/researchNote'
import { loadLatestResearchRun, loadResearchNotes } from '../../lib/research/researchNoteIo'
import { noteIdsToAsk, notesAsked } from '../../lib/research/researchNoteWords'
import { NoteChip, NoteFacts, NoteLine, NoteRunLine } from './PermitNote'

/**
 * Permits, the skim (punch list #302): step one. One permit on one card, best first, with two
 * answers, Investigate or Pass, by button, and by arrow key on a desk. Nothing is typed: a pass offers
 * four one-tap reasons in the bar under the next card, and the bar is the undo. An answer is held
 * a few seconds before it is written, so Undo has something to take back. The deck has no window:
 * a permit stays until it is answered. The Who line and the Property line open the two sheets.
 * Two pictures sit across the top (PermitSkimLook), and on a phone a drag answers: right keeps,
 * left passes, with the word showing as the card passes a third of its width.
 *
 * In `second` mode the same deck deals what someone else passed (permitSecondLook): the card says
 * who passed and why, Investigate sends it to Investigating under this person's name, and Pass closes it for good.
 *
 * Three presses stand over the deck (punch list #464, step 1), one a band of what we want: We want it,
 * Acceptable, Likely not a fit, each with its count. None is lit when the deck opens, so the order is
 * the one it always was. A press narrows the deck to its band, and a second press shows every permit
 * again. The card says its band on a chip, and what fits, what is missing and what to watch for.
 */
const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.8125rem' }
const cardStyle: CSSProperties = { position: 'relative', touchAction: 'pan-y', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, boxShadow: '0 2px 6px rgba(0,0,0,0.06)' }
// On a phone the two answers stay at the foot of the screen, over the app's own bottom bar, however tall the card is.
/**
 * At a desk the answer bar is drawn under the card, which at 1280 by 800 put its reasons and **Undo** under the
 * window's foot (finding 864). It keeps the foot of the window for as long as it is up, as the two answers do on a phone.
 */
const stickyBar: CSSProperties = { position: 'sticky', bottom: 16, zIndex: 6 }
const stickyAnswers: CSSProperties = { position: 'sticky', bottom: 'calc(var(--app-bottom-chrome, 0px) + 8px)', background: 'var(--surface)', borderTop: '1px solid var(--border)', borderRadius: '0 0 14px 14px', zIndex: 5 }
const factRow: CSSProperties = { display: 'grid', gridTemplateColumns: '74px minmax(0, 1fr) auto', gap: 8, alignItems: 'start', padding: '10px 0', borderTop: '1px solid var(--border)', fontSize: '0.875rem', textAlign: 'left', width: '100%', background: 'transparent', color: 'var(--text)', fontFamily: 'inherit' }
const factName: CSSProperties = { fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)', paddingTop: 2 }
const pill = (tone: 'green' | 'grey' | 'blue' | 'amber'): CSSProperties => ({
  display: 'inline-block',
  borderRadius: 999,
  padding: '2px 9px',
  fontSize: '0.75rem',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  background: tone === 'green' ? 'var(--bg-green-tint)' : tone === 'blue' ? 'var(--bg-blue-tint)' : tone === 'amber' ? 'var(--bg-amber-tint)' : 'var(--bg-200)',
  color: tone === 'green' ? 'var(--text-green-700)' : tone === 'blue' ? 'var(--text-blue-800)' : tone === 'amber' ? 'var(--text-amber-800)' : 'var(--text-700)',
})
/** A band's mark: the edge of its press and the colour of its chip. Marks, so the three stay apart in both themes. */
const BAND_EDGE: Record<BandKey, string> = { want: 'var(--text-green-700)', acceptable: 'var(--text-amber-700)', not_fit: 'var(--border-strong)' }
const BAND_PILL: Record<BandKey, 'green' | 'amber' | 'grey'> = { want: 'green', acceptable: 'amber', not_fit: 'grey' }
const bandLine: CSSProperties = { fontSize: '0.8125rem', lineHeight: 1.45, marginTop: 2 }
const keyCap: CSSProperties = { font: 'inherit', fontSize: '0.6875rem', fontWeight: 600, border: '1px solid currentColor', borderRadius: 4, padding: '0 5px', opacity: 0.75 }

type Pending = { card: SkimCard; answer: SkimAnswer; reasonCode: PassReasonCode | null; forUserId: string | null }

/** A person a kept permit can be handed to. */
export type Researcher = { id: string; name: string }
/** What an answer changed on a row, handed up so the step strip and the lists read it without a reload. */
/** What the last band's one press left: the permits it passed, and the ones a press or its undo could not write, each with why. */
type BandRun = { passed: Array<{ id: string; name: string }>; failed: Array<{ name: string; why: string }>; failedVerb: 'pass' | 'put back' }
export type AnsweredPatch = Pick<ResearchPermitRow, 'verdict' | 'verdict_reason' | 'verdict_reason_code' | 'verdict_for_user' | 'verdict_for_name' | 'verdict_at' | 'verdict_by'>
type Parcel = { state: 'loading' } | { state: 'done'; facts: ParcelFacts | null }

/** The property line's words from the county's parcel: the owner, and what stands on the lot. */
export function PermitSkimDeck({
  choices,
  authUserId,
  city,
  floor,
  todayYmd,
  isMobile,
  rows,
  loading,
  error,
  researchers,
  onReload,
  onAnswered,
  onDigIn,
  onLive,
  mode = 'skim',
  onSecondLook,
  quietSince = null,
}: {
  choices?: SkimChoices
  authUserId: string
  city: string
  /** The city's newest permit day when its own source has stopped publishing (`cityQuiet`), else null: the caught-up words then say what stopped. */
  quietSince?: string | null
  floor: ValueFloor
  todayYmd: string
  isMobile: boolean
  /** Every permit the feed has brought, with no window: the tab reads them once for the deck, the strip and the lists. */
  rows: readonly ResearchPermitRow[]
  loading: boolean
  error: string | null
  /** The people a keep can be handed to. Empty when the list cannot be read: the bar then offers no names. */
  researchers: readonly Researcher[]
  onReload: () => void
  /** An answer was written: what it changed on the row. */
  onAnswered: (permitId: string, patch: AnsweredPatch) => void
  /** Opens the kept permits, where step two works them. */
  onDigIn: () => void
  /** The deck's own count and the answer it holds, for the strip above it. Null while it reads, when it fails and when it closes. */
  onLive?: (live: SkimLive | null) => void
  /** `second` deals what someone else passed, for a second look. */
  mode?: 'skim' | 'second'
  /** Opens the second look, offered once the skim is caught up. */
  onSecondLook?: () => void
}) {
  const { showToast } = useToastContext()
  const { anchor: office, settled: officeSettled } = useOfficeAnchorState(true)
  const [history, setHistory] = useState<Map<string, ContactHistory>>(new Map())
  const [askedKeys, setAskedKeys] = useState<ReadonlySet<string>>(new Set())
  const [done, setDone] = useState<Set<string>>(new Set())
  const [tally, setTally] = useState({ kept: 0, passed: 0 })
  const [pending, setPending] = useState<Pending | null>(null)
  const pendingRef = useRef<Pending | null>(null)
  const [parcels, setParcels] = useState<Map<string, Parcel>>(new Map())
  const [histories, setHistories] = useState<Map<string, HistoryEvent[]>>(new Map())
  const [sheet, setSheet] = useState<{ kind: 'who' | 'site'; card: SkimCard } | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const drag = useRef<{ id: number; x: number; y: number; width: number; live: boolean } | null>(null)
  const [dx, setDx] = useState(0)
  /** The band the deck is narrowed to. None when it opens: every permit, best first. */
  const [bandOn, setBandOn] = useState<BandKey | null>(null)
  // What the last band's one press did, kept while the band is open so one press can put it back.
  const [bandRun, setBandRun] = useState<BandRun | null>(null)
  const [bandBusy, setBandBusy] = useState(false)
  // What a robot read ahead (punch list #464, step 4): a note a permit, and the newest run's count.
  const [notes, setNotes] = useState<ReadonlyMap<string, NoteRow>>(new Map())
  const [noteIdsAsked, setNoteIdsAsked] = useState<ReadonlySet<string>>(new Set())
  const noteIdsAsking = useRef<Set<string>>(new Set())
  const [run, setRun] = useState<{ asked: boolean; row: RunRow | null }>({ asked: false, row: null })

  // Our history with the names in the deck alone, one read, fail-soft: the deck stands without it.
  const waitingKeys = useMemo(() => [...new Set(rowsAboveFloor(rows, floor).filter((r) => (mode === 'second' ? waitsOnSecondLook(r, authUserId) : placeOf(r).place === 'skim')).flatMap((r) => contactKeys(r.contact)))].sort().join('|'), [rows, floor, mode, authUserId])
  useEffect(() => {
    if (waitingKeys === '') return
    const keys = waitingKeys.split('|')
    let live = true
    // The read ends either way, so the deck is never left waiting on a history that failed.
    const ended = (h: Map<string, ContactHistory>) => {
      if (!live) return
      setHistory((held) => withHistoryRead(held, h))
      setAskedKeys((asked) => withAskedKeys(asked, keys))
    }
    loadContactHistory(keys)
      .then(ended)
      .catch(() => ended(new Map()))
    return () => {
      live = false
    }
  }, [waitingKeys])
  // The order, the three counts and a card's band all read the history and the office point, so
  // the deck draws once both reads have ended and never says a count it then takes back (finding 853).
  // The sheet as the office has changed it (step 2) moves a band too, so the deck waits for its read as well.
  // A sheet that cannot be read is today's rules and holds nothing up.
  const permitSheet = usePermitSheet(authUserId)
  const fitSheet = permitSheet.sheet
  const sheetSettled = sheetReadEnded(permitSheet)
  const settled = useMemo(() => skimInputsSettled(waitingKeys === '' ? [] : waitingKeys.split('|'), askedKeys, officeSettled, sheetSettled), [waitingKeys, askedKeys, officeSettled, sheetSettled])

  const { deck, bands, skimCtx } = useMemo(() => {
    const ctx = { todayYmd, office, history, scoreMiles: scoresMiles(city, office), ...skimBuilderContext(rows) }
    const cards = (mode === 'second' ? secondLookDeck(rows, ctx, floor, authUserId) : skimDeck(rows, ctx, floor)).filter((c) => !done.has(c.row.id))
    // Each card read against what we want. The order stays the score's.
    return { deck: cards, bands: new Map<string, PermitBand>(cards.map((c) => [c.row.id, permitBand(c, ctx, fitSheet)])), skimCtx: ctx }
  }, [rows, todayYmd, office, history, floor, done, mode, authUserId, city, fitSheet])
  const filters = choices?.filters ?? clearSkim
  const narrowed = isNarrowed(filters)
  const matching = useMemo(() => narrowed ? deck.filter(c => matchesSkim(c.row, filters)) : deck, [deck, filters, narrowed])
  const counts = useMemo(() => bandCounts(matching.map(c => bands.get(c.row.id)!)), [matching, bands])
  // The robot's notes for the deck's permits, asked once a permit, fail-soft: the deck stands without them.
  // The card waits for the answer as it waits for the history, so the violet line never arrives under a finger.
  const deckIds = useMemo(() => deck.map((c) => c.row.id), [deck])
  useEffect(() => {
    const ids = noteIdsToAsk(deckIds, noteIdsAsking.current)
    if (ids.length === 0) return
    for (const id of ids) noteIdsAsking.current.add(id)
    // The read ends either way. A deck that changes while it is out still gets its answer.
    const ended = (rows: readonly NoteRow[]) => {
      if (rows.length > 0) setNotes((held) => new Map([...held, ...rows.map((r) => [r.permit_id, r] as const)]))
      setNoteIdsAsked((asked) => new Set([...asked, ...ids]))
    }
    loadResearchNotes(ids)
      .then(ended)
      .catch(() => ended([]))
  }, [deckIds])
  useEffect(() => {
    loadLatestResearchRun()
      .then((row) => setRun({ asked: true, row }))
      .catch(() => setRun({ asked: true, row: null }))
  }, [])
  const notesSettled = run.asked && notesAsked(deckIds, noteIdsAsked)
  /** The cards dealt: the whole deck, or the one band a person pressed. */
  const dealt = useMemo(() => (bandOn ? matching.filter((c) => bands.get(c.row.id)?.band === bandOn) : matching), [matching, bands, bandOn])
  // The last band's one press (step 3): what it would pass and what it holds back for a look. The skim's alone.
  const lastBand = useMemo(() => (mode === 'skim' && !narrowed && bandOn === 'not_fit' ? lastBandPass(dealt, skimCtx, fitSheet) : null), [mode, narrowed, bandOn, dealt, skimCtx, fitSheet])
  // How far back the builder's count can see (punch list #307): the day the records start, or a year.
  const recordsStart = usePermitRecordsStart(city)
  const reach = reachWords(recordsReach(recordsStart, todayYmd), todayYmd)
  const top = dealt[0] ?? null
  // A kept permit the tab has not yet been told about is still held here, so the press counts it.
  const keptCount = useMemo(() => placeCounts(rows, floor).kept + (pending?.answer === 'keep' ? 1 : 0), [rows, floor, pending])

  // The strip above is the one count on the page, so it reads the deck's number and the held answer.
  const left = deck.length
  const heldAnswer = pending?.answer ?? null
  // Finding 865: the bar's reasons and Undo stand where the *A new version is ready* pill is pinned, so the pill waits.
  useAnswerBarHoldsUpdatePill(pending != null)
  const deckReady = !loading && !error && settled && notesSettled
  useEffect(() => {
    onLive?.(deckReady ? { mode, left, held: heldAnswer } : null)
  }, [onLive, deckReady, mode, left, heldAnswer])
  useEffect(() => () => onLive?.(null), [onLive])

  /** Write one held answer. A failure names the permit, says why, and puts the card back. */
  const write = useCallback(
    async (p: Pending) => {
      // A second look writes its own words and an sl_ code; the skim writes the tapped reason, if any.
      const v = mode === 'second' ? secondLookVerdict(p.answer, p.reasonCode, p.card.row.verdict_by_name) : { ...skimVerdict(p.answer, p.reasonCode), reasonCode: p.answer === 'pass' ? p.reasonCode : null }
      try {
        await recordVerdict({ permitId: p.card.row.id, verdict: v.verdict, reason: v.reason, lookAgainOn: null, prospectId: null, userId: authUserId, reasonCode: v.reasonCode, forUserId: p.answer === 'keep' ? p.forUserId : null })
        onAnswered(p.card.row.id, {
          verdict: v.verdict,
          verdict_reason: v.reason,
          verdict_reason_code: v.reasonCode,
          verdict_for_user: p.answer === 'keep' ? p.forUserId : null,
          verdict_for_name: p.answer === 'keep' ? (researchers.find((r) => r.id === p.forUserId)?.name ?? null) : null,
          verdict_at: new Date().toISOString(),
          verdict_by: authUserId,
        })
      } catch (e) {
        showToast(`${p.card.row.address ?? p.card.row.permit_number} was not saved. ${formatErrorMessage(e)}`, 'error')
        setDone((prev) => {
          const next = new Set(prev)
          next.delete(p.card.row.id)
          return next
        })
        setTally((t) => (p.answer === 'keep' ? { ...t, kept: Math.max(0, t.kept - 1) } : { ...t, passed: Math.max(0, t.passed - 1) }))
      }
    },
    [authUserId, showToast, onAnswered, researchers, mode],
  )

  const flush = useCallback(() => {
    const p = pendingRef.current
    if (!p) return
    pendingRef.current = null
    setPending(null)
    void write(p)
  }, [write])

  const answer = useCallback(
    (card: SkimCard, a: SkimAnswer) => {
      flush()
      const p: Pending = { card, answer: a, reasonCode: null, forUserId: null }
      pendingRef.current = p
      setPending(p)
      setSheet(null)
      setDone((prev) => new Set(prev).add(card.row.id))
      setTally((t) => (a === 'keep' ? { ...t, kept: t.kept + 1 } : { ...t, passed: t.passed + 1 }))
    },
    [flush],
  )

  const undo = useCallback(() => {
    const p = pendingRef.current
    if (!p) return
    pendingRef.current = null
    setPending(null)
    setDone((prev) => {
      const next = new Set(prev)
      next.delete(p.card.row.id)
      return next
    })
    setTally((t) => (p.answer === 'keep' ? { ...t, kept: Math.max(0, t.kept - 1) } : { ...t, passed: Math.max(0, t.passed - 1) }))
  }, [])

  /** Pass what the last band's press is ready to pass, one row a permit. A row that fails is named after, and the rest still pass. */
  const passBand = useCallback(async () => {
    const ready = lastBand?.pass ?? []
    if (ready.length === 0 || bandBusy) return
    flush()
    setBandBusy(true)
    const passed: BandRun['passed'] = []
    const failed: BandRun['failed'] = []
    for (const p of ready) {
      const name = p.card.row.address ?? p.card.row.permit_number
      try {
        await recordVerdict({ permitId: p.card.row.id, verdict: 'not_for_us', reason: p.reason, lookAgainOn: null, prospectId: null, userId: authUserId, reasonCode: BAND_PASS_CODE })
        passed.push({ id: p.card.row.id, name })
        onAnswered(p.card.row.id, { verdict: 'not_for_us', verdict_reason: p.reason, verdict_reason_code: BAND_PASS_CODE, verdict_for_user: null, verdict_for_name: null, verdict_at: new Date().toISOString(), verdict_by: authUserId })
      } catch (e) {
        failed.push({ name, why: formatErrorMessage(e) })
      }
    }
    setTally((t) => ({ ...t, passed: t.passed + passed.length }))
    // A second press, after a row that failed, adds to what the first passed, so one Undo still puts all of it back.
    setBandRun((prev) => ({ passed: [...(prev?.passed ?? []), ...passed], failed, failedVerb: 'pass' }))
    setBandBusy(false)
  }, [lastBand, bandBusy, flush, authUserId, onAnswered])

  /** Put back every permit the press passed. The table only grows, so each is one more row. */
  const undoBand = useCallback(async () => {
    const run = bandRun
    if (!run || run.passed.length === 0 || bandBusy) return
    setBandBusy(true)
    const still: BandRun['passed'] = []
    const failed: BandRun['failed'] = []
    let back = 0
    for (const p of run.passed) {
      try {
        await putBackPermit(p.id, authUserId)
        back++
        onAnswered(p.id, { verdict: null, verdict_reason: 'Put back on the skim.', verdict_reason_code: null, verdict_for_user: null, verdict_for_name: null, verdict_at: new Date().toISOString(), verdict_by: authUserId })
      } catch (e) {
        still.push(p)
        failed.push({ name: p.name, why: formatErrorMessage(e) })
      }
    }
    setTally((t) => ({ ...t, passed: Math.max(0, t.passed - back) }))
    const said = batchOutcomeWords({ verb: 'go back', past: 'put back', done: back, failed: failed.length, noun: 'permit' })
    showToast(said.line, said.tone === 'success' ? 'success' : 'error')
    setBandRun(failed.length > 0 ? { passed: still, failed, failedVerb: 'put back' } : null)
    setBandBusy(false)
  }, [bandRun, bandBusy, authUserId, onAnswered, showToast])

  const pickReason = useCallback((code: PassReasonCode) => {
    const p = pendingRef.current
    if (!p || p.answer !== 'pass') return
    const next: Pending = { ...p, reasonCode: p.reasonCode === code ? null : code }
    pendingRef.current = next
    setPending(next)
  }, [])

  const pickFor = useCallback((userId: string | null) => {
    const p = pendingRef.current
    if (!p || p.answer !== 'keep') return
    const next: Pending = { ...p, forUserId: userId }
    pendingRef.current = next
    setPending(next)
  }, [])

  // A held answer is written after a few seconds, when the tab is hidden, and when the deck closes.
  useEffect(() => {
    if (!pending) return
    const t = window.setTimeout(flush, SKIM_HOLD_MS)
    return () => window.clearTimeout(t)
  }, [pending, flush])
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
    }
  }, [flush])
  const flushRef = useRef(flush)
  useEffect(() => {
    flushRef.current = flush
  }, [flush])
  useEffect(() => () => flushRef.current(), [])

  // The county's owner of record for the top card: the same cached call the sheets make.
  const topId = top?.row.id ?? null
  const topAddress = top?.row.address ?? null
  const topLat = top?.row.lat ?? null
  const topLng = top?.row.lng ?? null
  useEffect(() => {
    if (!topId || !topAddress) return
    let live = true
    setParcels((prev) => (prev.has(topId) ? prev : new Map(prev).set(topId, { state: 'loading' })))
    lookupParcel(topAddress, city, false, { lat: topLat, lng: topLng, id: topId })
      .then((a) => live && setParcels((prev) => new Map(prev).set(topId, { state: 'done', facts: a.facts })))
      .catch(() => live && setParcels((prev) => new Map(prev).set(topId, { state: 'done', facts: null })))
    return () => {
      live = false
    }
  }, [topId, topAddress, topLat, topLng, city])

  // What was done on the top card before: who moved it, where to and when. Fail-soft, the card stands without it.
  useEffect(() => {
    if (!topId) return
    let live = true
    loadPermitHistory(topId)
      .then((list) => live && setHistories((prev) => new Map(prev).set(topId, list)))
      .catch(() => live && setHistories((prev) => new Map(prev).set(topId, [])))
    return () => {
      live = false
    }
  }, [topId])

  // The desk's keys. They rest while a sheet is open or a field has the caret.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheet || e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (document.querySelector('[role="dialog"]')) return
      const act = skimKeyAct(e.key)
      if (!act) return
      if (act.act === 'undo') {
        if (!pendingRef.current) return
        e.preventDefault()
        undo()
      } else if (act.act === 'reason') {
        if (pendingRef.current?.answer !== 'pass') return
        e.preventDefault()
        pickReason(act.code)
      } else if (top) {
        e.preventDefault()
        if (act.act === 'open') setSheet({ kind: 'site', card: top })
        else answer(top, act.act)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheet, top, answer, undo, pickReason])

  // The swipe: a touch drags the card; past a third of its width it answers, short of it the card springs back.
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return
    if (!swipeMayStart(e.pointerType, e.clientX, window.innerWidth)) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, width: cardRef.current?.offsetWidth ?? 320, live: false }
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const moved = e.clientX - d.x
    if (!d.live) {
      if (swipeIsScroll(moved, e.clientY - d.y)) {
        drag.current = null
        return
      }
      if (Math.abs(moved) < 8) return
      d.live = true
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // A browser that will not capture still gets the moves while the finger is on the card.
      }
    }
    setDx(moved)
  }
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const d = drag.current
    drag.current = null
    setDx(0)
    if (!d || !d.live || cancelled || !top) return
    const a = swipeAnswer(e.clientX - d.x, d.width)
    if (a) answer(top, a)
  }

  const bar = pending && (
    <div role="status" data-skim-answer-bar="" style={{ margin: isMobile ? '0 0 10px' : '14px 0 0', padding: '10px 12px', borderRadius: 10, background: 'var(--text-strong)', color: 'var(--surface)', fontSize: '0.8125rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, ...(isMobile ? null : stickyBar) }}>
      <span>{pending.answer === 'keep' && researchers.length > 0 ? 'Investigating. Who?' : mode === 'second' ? secondLookAnsweredWords(pending.answer) : answeredWords(pending.answer)}</span>
      {pending.answer === 'keep' &&
        researchers.length > 0 &&
        [{ id: null as string | null, name: 'Anyone' }, ...researchers.slice(0, 8)].map((r) => {
          const on = pending.forUserId === r.id
          return (
            <button key={r.id ?? 'anyone'} type="button" aria-pressed={on} onClick={() => pickFor(r.id)} style={{ font: 'inherit', fontSize: '0.8125rem', fontWeight: 600, borderRadius: 999, border: '1px solid var(--surface)', background: on ? 'var(--surface)' : 'transparent', color: on ? 'var(--text-strong)' : 'var(--surface)', padding: '3px 10px', minHeight: 32, cursor: 'pointer' }}>
              {r.id === authUserId ? 'Me' : r.name}
            </button>
          )
        })}
      {pending.answer === 'pass' &&
        PASS_REASONS.map((r) => {
          const on = pending.reasonCode === r.code
          return (
            <button key={r.code} type="button" aria-pressed={on} onClick={() => pickReason(r.code)} style={{ font: 'inherit', fontSize: '0.8125rem', fontWeight: 600, borderRadius: 999, border: '1px solid var(--surface)', background: on ? 'var(--surface)' : 'transparent', color: on ? 'var(--text-strong)' : 'var(--surface)', padding: '3px 10px', minHeight: 32, cursor: 'pointer' }}>
              {r.words}
            </button>
          )
        })}
      <span style={{ flex: '1 1 auto' }} />
      <button type="button" onClick={undo} style={{ font: 'inherit', fontSize: '0.8125rem', fontWeight: 700, background: 'transparent', border: 0, color: 'var(--surface)', textDecoration: 'underline', padding: '3px 4px', minHeight: 32, cursor: 'pointer' }}>
        Undo
      </button>
    </div>
  )

  const bandGroup = deck.length > 0 && (
    <div role="group" aria-label="What we want, in three bands" style={isMobile ? { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 } : { display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {BANDS.map((b) => {
        const on = bandOn === b
        return (
          <button
            key={b}
            type="button"
            aria-pressed={on}
            aria-label={`${counts[b]} ${BAND_WORDS[b]}`}
            onClick={() => {
              setBandOn(on ? null : b)
              setBandRun(null)
            }}
            title={on ? 'Show every permit again' : `Deal only ${BAND_WORDS[b]}`}
            style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'flex-start' : 'baseline', gap: isMobile ? 0 : 8, minHeight: 44, minWidth: 0, padding: isMobile ? '5px 8px' : '6px 12px', borderRadius: 8, border: '1px solid var(--border)', borderLeft: `4px solid ${BAND_EDGE[b]}`, background: 'var(--surface)', color: 'var(--text)', fontFamily: 'inherit', fontSize: isMobile ? '0.75rem' : '0.875rem', textAlign: 'left', cursor: 'pointer', outline: on ? '2px solid #2563eb' : undefined, outlineOffset: on ? 1 : undefined }}
          >
            <b style={{ fontSize: '1.125rem', lineHeight: 1.2 }}>{counts[b]}</b>
            <span style={{ whiteSpace: 'nowrap' }}>{BAND_WORDS[b]}</span>
          </button>
        )
      })}
    </div>
  )
  // Under the three presses, the skim says how many a robot read this morning and how many wait (step 4).
  const bandPresses = bandGroup && (
    <>
      {bandGroup}
      {mode === 'skim' && run.row && <NoteRunLine run={run.row} todayYmd={todayYmd} />}
    </>
  )

  // The last band's box (step 3): the count and the one press, what is held back for a look, and after the press what it did with Undo.
  const bandReady = lastBand?.pass.length ?? 0
  const bandHeld = lastBand?.held ?? []
  const bandPress = bandPassLabel(bandReady, bandHeld.length)
  const bandHeldHead = bandHeldHeadWords(bandRun && bandRun.passed.length > 0 ? Math.max(1, bandReady) : bandReady, bandHeld.length)
  const bandSaid = bandRun && bandRun.failedVerb === 'pass' ? batchOutcomeWords({ verb: 'pass', past: 'passed', done: bandRun.passed.length, failed: bandRun.failed.length, noun: 'permit' }) : null
  const bandFailedHead = bandRun && bandRun.failed.length > 0 ? (bandSaid?.head ?? batchOutcomeWords({ verb: 'go back', past: 'put back', done: 0, failed: bandRun.failed.length, noun: 'permit' }).head) : null
  const bandBoxPress: CSSProperties = { fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 700, borderRadius: 8, padding: '8px 14px', minHeight: 44, border: 0, cursor: 'pointer' }
  const bandBox = mode === 'skim' && (bandRun || (lastBand && bandReady + bandHeld.length > 0)) && (
    <section aria-label="Pass the last band" style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', padding: '10px 12px', fontSize: '0.875rem', color: 'var(--text)', display: 'flex', flexDirection: 'column', gap: 6 }}>
      {bandRun && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span>
            {bandSaid && <b>{bandSaid.line}</b>}
            {bandRun.passed.length > 0 && (
              <span style={muted}>
                {bandSaid ? ' ' : ''}Each says <i>{BAND_PASS_WORDS.replace(/\.$/, '')}</i>, with the line that put it here.
              </span>
            )}
          </span>
          {bandRun.passed.length > 0 && (
            <button type="button" aria-disabled={bandBusy} onClick={() => void undoBand()} style={bandBusy ? { ...bandBoxPress, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' } : { ...bandBoxPress, background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}>
              {bandBusy ? 'Putting back…' : 'Undo'}
            </button>
          )}
        </div>
      )}
      {bandRun && bandFailedHead && (
        <div role="alert" style={{ color: 'var(--text-red-700)' }}>
          <div>{bandFailedHead}</div>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            {bandRun.failed.map((f, i) => (
              <li key={`${f.name}-${i}`}>
                {f.name}. {f.why}
              </li>
            ))}
          </ul>
        </div>
      )}
      {lastBand && (!bandRun || bandRun.passed.length === 0 || bandReady > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <b>{bandPassHeadWords(bandReady + bandHeld.length)}</b>
          <button type="button" aria-disabled={bandPress.dead || bandBusy} onClick={() => void passBand()} style={bandPress.dead || bandBusy ? { ...bandBoxPress, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' } : { ...bandBoxPress, background: '#2563eb', color: '#ffffff' }}>
            {bandBusy ? 'Passing…' : bandPress.label}
          </button>
        </div>
      )}
      {lastBand && bandHeldHead && (
        <div>
          <div style={muted}>{bandHeldHead}</div>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            {bandHeld.map((h) => (
              <li key={h.card.row.id}>{bandHeldLineWords(h)}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )

  if (loading || (!error && !(settled && notesSettled))) return <div style={muted}>Reading the permits…</div>
  if (error) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', color: 'var(--text-red-700)', fontSize: '0.875rem' }}>
        <span>{error}</span>
        <button type="button" onClick={onReload} style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: '0.8125rem', cursor: 'pointer' }}>
          Retry
        </button>
      </div>
    )
  }

  const tools = choices && <PermitSkimFilters filters={filters} rows={rows} done={done} floor={floor} current={top?.row} count={matching.length} total={deck.length} busy={bandBusy} review={onDigIn}
    apply={(next, limit) => { setBandOn(null); choices.apply(next, limit) }} />
  if (!top && narrowed && !matching.length) {
    return <div style={{ display: 'grid', gap: 10 }}>
      {tools}
      {bandBox}
      <EmptyState main="Nothing matches these filters." next={{ label: 'Clear filters', onPress: () => { setBandOn(null); choices?.apply(clearSkim, 0) } }} tail="shows every waiting permit." compact />
      {bar}
    </div>
  }
  if (!top && bandOn && deck.length > 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tools}
        {bandPresses}
        {bandBox}
        <div style={{ maxWidth: 560, margin: '0 auto', width: '100%' }}>
          <div style={{ ...cardStyle, padding: '1.5rem 1rem', textAlign: 'center' }}>
            <EmptyState main={bandEmptyWords(bandOn, mode === 'second')} next={{ label: narrowed ? 'Show all matches' : 'Show every permit', onPress: () => setBandOn(null) }} tail={`deals the ${matching.length} that still ${matching.length === 1 ? 'waits' : 'wait'}.`} compact />
          </div>
          {bar}
        </div>
      </div>
    )
  }

  if (!top) {
    const dig = digInWords(keptCount)
    const again = mode === 'skim' && onSecondLook ? secondLookCount(rows, floor, authUserId) : 0
    return (
      <div style={{ maxWidth: 560, margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: bandBox || tools ? 10 : 0 }}>
        {tools}
        {bandBox}
        <div style={{ ...cardStyle, padding: '1.5rem 1rem', textAlign: 'center' }}>
          {mode === 'second' ? <EmptyState main="Nothing waiting on a second look." tail={secondLookCaughtUpWords(tally.kept, tally.passed)} compact /> : <EmptyState main="Nothing waiting on a skim." tail={caughtUpWords(tally.kept, tally.passed, quietSince ? { city, since: quietSince } : null, todayYmd)} compact />}
          {dig && (
            <button type="button" onClick={onDigIn} style={{ background: '#2563eb', color: '#ffffff', border: 0, borderRadius: 10, padding: '12px 18px', fontSize: '0.9375rem', fontWeight: 700, minHeight: 48, cursor: 'pointer', width: '100%', maxWidth: 360 }}>
              {dig}
            </button>
          )}
          {again > 0 && (
            <button type="button" onClick={onSecondLook} style={{ background: 'var(--surface)', color: 'var(--text-link)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 18px', fontSize: '0.9375rem', fontWeight: 700, minHeight: 48, cursor: 'pointer', width: '100%', maxWidth: 360, marginTop: dig ? 8 : 0 }}>
              Second look · {again} someone else passed
            </button>
          )}
        </div>
        {bar}
      </div>
    )
  }

  const row = top.row
  const answered = tally.kept + tally.passed
  const parcel = parcels.get(row.id)
  const asks = googleAsksForContact(row.contact, row.city)
  const where = [row.address ?? row.permit_number, row.zip].filter(Boolean).join(', ')
  const far = milesWords(top.miles)
  const side = skimCardSidePadding(isMobile)
  const band = bands.get(row.id) ?? null
  const noteRow = notes.get(row.id) ?? null
  const note = noteRow ? noteOfRow(noteRow) : null
  const passPress = (
    <button type="button" onClick={() => answer(top, 'pass')} style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 10, minHeight: isMobile ? 52 : 44, fontSize: '0.9375rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      {!isMobile && (
        <kbd aria-hidden="true" style={keyCap}>
          ←
        </kbd>
      )}
      Pass
    </button>
  )
  const keepPress = (
    <button type="button" onClick={() => answer(top, 'keep')} style={{ background: '#15803d', color: '#ffffff', border: 0, borderRadius: 10, minHeight: isMobile ? 52 : 44, fontSize: '0.9375rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      Investigate
      {!isMobile && (
        <kbd aria-hidden="true" style={keyCap}>
          →
        </kbd>
      )}
    </button>
  )
  // A second-look card says the pass in its amber line, so its history starts one answer earlier.
  const past = cardHistory(histories.get(row.id) ?? [], 2, mode === 'second' ? 1 : 0)
  const earlier = earlierWords(past.earlier)

  const pull = swipeProgress(dx, drag.current?.width ?? 320)
  const stamp: CSSProperties = { position: 'absolute', top: 16, zIndex: 6, fontWeight: 800, fontSize: '1.375rem', letterSpacing: '0.08em', padding: '2px 12px', borderRadius: 8, border: '3px solid', background: 'var(--surface)', pointerEvents: 'none' }
  const card = (
    <div
      ref={cardRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endDrag(e, false)}
      onPointerCancel={(e) => endDrag(e, true)}
      style={{ ...cardStyle, transform: dx ? `translateX(${dx}px) rotate(${dx / 22}deg)` : undefined, transition: dx ? 'none' : 'transform 150ms ease-out' }}
    >
      {dx !== 0 && (
        <>
          <span aria-hidden="true" style={{ ...stamp, left: 14, fontSize: '1rem', color: 'var(--text-green-700)', opacity: Math.max(0, pull), transform: 'rotate(-12deg)' }}>
            INVESTIGATE
          </span>
          <span aria-hidden="true" style={{ ...stamp, right: 14, color: 'var(--text-muted)', opacity: Math.max(0, -pull), transform: 'rotate(12deg)' }}>
            PASS
          </span>
        </>
      )}
      <PermitSkimLook row={row} milesWords={far} compact={isMobile} />
      {mode === 'second' && <div style={{ padding: `7px ${side}px`, background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', fontSize: '0.8125rem', fontWeight: 600 }}>{passedByWords(row, todayYmd)}</div>}
      <div style={{ padding: `14px ${side}px 4px` }}>
        {/* The head: what it is and its band, where, when and who, then the three lines. At a desk the two answers stand at its right. */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) 150px', gap: '6px 14px', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>{row.work_type ?? 'Permit'}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
              <h3 style={{ margin: 0, fontSize: '1.1875rem', lineHeight: 1.25 }}>{skimTitle(row)}</h3>
              {band && <span style={pill(BAND_PILL[band.band])}>{BAND_WORDS[band.band]}</span>}
              {noteRow && <NoteChip readAt={noteRow.read_at} todayYmd={todayYmd} />}
            </div>
            <div style={{ fontSize: '0.9375rem', marginTop: 2 }}>{skimMoney(row)}</div>
            {choices && <SkimLocation row={row} />}
            <div style={{ ...muted, marginTop: 6, overflowWrap: 'anywhere' }}>
              <span style={{ color: 'var(--text)' }}>{where}</span>
              {[filedWords(row, todayYmd), row.contact].filter(Boolean).map((w) => ` · ${w}`).join('')}
            </div>
            {band && (
              <div style={{ marginTop: 4 }}>
                <div style={bandLine}>
                  <b style={{ color: 'var(--text-green-700)' }}>Fits.</b> {bandLineWords(band.fits)}
                </div>
                <div style={bandLine}>
                  <b style={{ color: 'var(--text-amber-800)' }}>Missing.</b> {bandLineWords(band.missing)}
                </div>
                <div style={bandLine}>
                  <b style={{ color: 'var(--text-red-700)' }}>Watch for.</b> {bandLineWords(band.watch)}
                </div>
              </div>
            )}
            {note && <NoteLine note={note} style={bandLine} />}
          </div>
          {!isMobile && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {keepPress}
              {passPress}
            </div>
          )}
        </div>

        <div style={factRow}>
          <span style={factName}>Who</span>
          <span style={{ minWidth: 0 }}>
            {row.contact ? (
              <button type="button" onClick={() => setSheet({ kind: 'who', card: top })} style={{ background: 'transparent', border: 0, padding: 0, font: 'inherit', fontWeight: 700, color: 'var(--text-link)', textAlign: 'left', cursor: 'pointer' }} title="Who pulled it: the company on Google, our history, their other permits">
                {row.contact}
              </button>
            ) : (
              <span style={muted}>nobody named</span>
            )}{' '}
            {row.builder_mark === 'good' && <span style={pill('green')}>Good</span>}
            {row.builder_mark === 'avoid' && <span style={{ ...pill('grey'), background: 'var(--bg-red-tint, var(--bg-200))', color: 'var(--text-red-700)' }}>Avoid</span>}{' '}
            {isBuilderKind(row.builder_kind) && row.builder_kind === 'files_for_others' ? <span style={pill('grey')}>{BUILDER_KIND_WORDS.files_for_others}</span> : <span style={pill(top.hint.tone === 'warm' ? 'amber' : top.hint.tone === 'new' ? 'blue' : 'grey')}>{top.hint.word}</span>}
            {row.builder_mark && row.builder_mark_reason ? (
              <span style={{ ...muted, display: 'block', marginTop: 2 }}>
                “{row.builder_mark_reason}”{row.builder_mark_by_name ? ` ${row.builder_mark_by_name}.` : ''}
              </span>
            ) : null}
            <span style={{ ...muted, display: 'block', marginTop: 2 }}>{row.builder_kind === 'files_for_others' ? 'Not who builds it. Read the owner under Property.' : top.hint.detail}</span>
            {builderLine(row, reach) && <span style={{ ...muted, display: 'block', marginTop: 2 }}>{builderLine(row, reach)}</span>}
            {nearbyPlumbingWords(row, true) && <span style={{ ...muted, display: 'block', marginTop: 2 }}>{nearbyPlumbingWords(row, true)}</span>}
          </span>
          <GoogleSearchPress ask={asks.company ?? asks.person} />
        </div>

        {/* Every card in the deck has no plumber yet, and the green line says so: a phone spends the row on the answers. */}
        {!isMobile && (
          <div style={factRow}>
            <span style={factName}>Plumber</span>
            <span>
              <span style={pill('green')}>none yet</span>
            </span>
            <span />
          </div>
        )}

        <div style={factRow}>
          <span style={factName}>Property</span>
          <span style={{ minWidth: 0 }}>
            <button type="button" onClick={() => setSheet({ kind: 'site', card: top })} style={{ background: 'transparent', border: 0, padding: 0, font: 'inherit', color: 'var(--text-link)', textAlign: 'left', cursor: 'pointer' }} title="The building: the permit as the city gave it, the property at the county, every permit on this address">
              {parcel?.state === 'done' && parcel.facts?.owner ? parcel.facts.owner : 'The permit and the county’s record'}
            </button>
            <span style={{ ...muted, display: 'block', marginTop: 2 }}>
              {!parcel || parcel.state === 'loading' ? 'Asking the county…' : parcel.facts ? lotWords(parcel.facts) : noParcelWords(city, true)}
            </span>
          </span>
          <span />
        </div>

        {past.lines.length > 0 && (
          <div style={factRow}>
            <span style={factName}>{mode === 'second' ? 'Before' : 'History'}</span>
            <span style={{ minWidth: 0 }}>
              {past.lines.map((l) => (
                <span key={l.id} style={{ display: 'block', overflowWrap: 'anywhere', fontSize: '0.8125rem', lineHeight: 1.45 }}>
                  {l.words}
                </span>
              ))}
              {earlier && (
                <button type="button" onClick={() => setSheet({ kind: 'site', card: top })} style={{ background: 'transparent', border: 0, padding: 0, marginTop: 2, font: 'inherit', fontSize: '0.8125rem', color: 'var(--text-link)', cursor: 'pointer' }} title="The building: everything that was done on this permit">
                  {earlier}
                </button>
              )}
            </span>
            <span />
          </div>
        )}

        {/* What the robot read ahead: each fact with where it came from, and what it could not find last. */}
        {note && (note.facts.length > 0 || note.couldNotFind.length > 0) && (
          <section aria-label="The robot’s read" style={{ borderTop: '1px solid var(--border)', padding: '10px 0', fontSize: '0.875rem', textAlign: 'left' }}>
            <div style={{ ...factName, color: 'var(--text-violet-800)', paddingTop: 0, marginBottom: 6 }}>The robot’s read</div>
            <NoteFacts note={note} />
          </section>
        )}
      </div>

      {/* On a phone the two answers keep the foot of the screen, Pass at the left as a swipe left passes. */}
      {isMobile && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: `12px ${side}px 12px`, ...stickyAnswers }}>
          {passPress}
          {keepPress}
        </div>
      )}
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* How far this sitting has come. Not drawn before the first answer: an empty bar under the strip says nothing. */}
      {answered > 0 && (
        <div aria-hidden="true" style={{ height: 4, borderRadius: 2, background: 'var(--border)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${Math.round((answered / Math.max(1, answered + deck.length)) * 100)}%`, background: '#2563eb' }} />
        </div>
      )}

      {tools}
      {bandPresses}
      {bandBox}

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : '220px minmax(0, 560px)', gap: 14, alignItems: 'start' }}>
        {!isMobile && (
          <div>
            <div style={{ ...factName, marginBottom: 4 }}>{bandOn ? `${BAND_WORDS[bandOn]} · best first` : 'Up next · best first'}</div>
            <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', overflow: 'hidden', fontSize: '0.8125rem' }}>
              {dealt.slice(0, 6).map((c, i) => (
                <div key={c.row.id} style={{ padding: '7px 10px', borderTop: i === 0 ? 0 : '1px solid var(--border)', background: i === 0 ? 'var(--bg-blue-tint)' : undefined }}>
                  <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{skimTitle(c.row)}</strong>
                  <span style={{ ...muted, fontSize: '0.72rem', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {[c.row.contact, c.miles != null ? `${c.miles} mi` : null].filter(Boolean).join(' · ') || c.row.address}
                  </span>
                </div>
              ))}
              {dealt.length > 6 && <div style={{ ...muted, padding: '7px 10px', borderTop: '1px solid var(--border)', fontSize: '0.72rem' }}>and {dealt.length - 6} more</div>}
            </div>
            {answered > 0 && (
              <div style={{ ...muted, fontSize: '0.75rem', paddingTop: 6 }}>
                This sitting: {tally.kept} to investigate, {tally.passed} passed
              </div>
            )}
          </div>
        )}
        <div>
          {isMobile && bar}
          {card}
          {!isMobile && (
            <div style={{ ...muted, fontSize: '0.75rem', display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center', paddingTop: 10 }}>
              <span>← Pass</span>
              <span>→ Investigate</span>
              <span>Z Undo</span>
              <span>Enter opens the building</span>
              <span>1 to 4 a pass reason</span>
            </div>
          )}
          {!isMobile && bar}
        </div>
      </div>

      {sheet?.kind === 'who' && (
        <WhoPulledItSheet row={sheet.card.row} hint={sheet.card.hint} onClose={() => setSheet(null)} onApproach={() => setSheet(null)} answers={{ onPass: () => answer(sheet.card, 'pass'), onKeep: () => answer(sheet.card, 'keep') }} />
      )}
      {sheet?.kind === 'site' && (
        <PermitBuildingSheet
          row={sheet.card.row}
          onClose={() => setSheet(null)}
          onDecide={() => setSheet(null)}
          onWho={() => setSheet({ kind: 'who', card: sheet.card })}
          answers={{ onPass: () => answer(sheet.card, 'pass'), onKeep: () => answer(sheet.card, 'keep') }}
        />
      )}
    </div>
  )
}
