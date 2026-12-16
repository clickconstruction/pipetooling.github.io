import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { LIEN_KIND_UNKNOWN_WORDS, keepDatesWhole, lienDateWords, lienFirmNext, lienFirmWaitingOn, lienLastWorkStepIsStandIn, lienMoveWords, lienWindowSpan, type LienTimeline, type LienTimelineMove, type LienTimelineStep, type LienTimelineStepKind } from '../../lib/jobs/lienTimeline'
import type { LienNextAct, LienNextActDoor } from '../../lib/jobs/lienNextAct'
import { lienLastWorkDoorWords } from '../../lib/jobs/lienLastWorkDoor'
import { lienDayValues, lienHasDayValue, type LienDayValueKind } from '../../lib/jobs/lienDayValues'
import { daysBetweenYmd } from '../../lib/jobs/billedExpectedPay'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { windowsAxis } from '../../lib/jobs/lienWindowsAxis'
import { setLienTimelineView, useLienTimelineView, type LienTimelineView, type LienTimelineViewScope } from '../../hooks/useLienTimelineView'

/**
 * The lien timeline drawn (v2.3761): the job's Chapter 53 steps on one rail,
 * today marked, one *Next on the path* line under it. `layout: 'row'` is the
 * rail; `'list'` is the same steps stacked, for a phone or a narrow pane,
 * where seven columns would be seven slivers; `'auto'` (the default) picks by
 * the strip's own width, not the viewport's — the desk's pane column is
 * narrow on a tablet too. `'mini'` is the row without its names, for a list
 * of jobs (PR 2). Reads the kernel's output only.
 *
 * Steps · Windows (v2.3815, punch list #42): the row and the list carry a switch in the
 * corner, remembered per browser. **Steps** is the strip above, plus a green first-day line
 * under each step that has one (`open since Aug 1`). **Windows** draws each paper as a bar
 * on a calendar, from its first day to its last, today marked and the days already gone
 * hatched. The mini row has no switch and never changes.
 *
 * Whose move (v2.3877, punch list #32): a small word under each live node — ours · the GC ·
 * the owner · county · counsel — and a *Waiting on* line under Next on the path. The demand
 * letter is a square node, because it is our paper and not a Chapter 53 step. The mini row
 * carries neither word nor line.
 *
 * One story (v2.4652): the row, the list and the calendar lead with a **verdict band** — Next
 * on the path, its aside and Waiting on, tinted by tone — because that sentence decides how
 * the rest is read. The calendar draws **every** window, the closed ones too (a grey bar struck
 * at its last day), a blocked lien as a dotted ghost of the window it never got, no date on a
 * step that cannot happen, the today line only across bar rows, an axis of at least three
 * months, a legend of only the marks drawn, and the papers that follow a filing as one quiet
 * sentence. The Job History box fixes the calendar and hides the switch.
 *
 * The band is a press (v2.7321): one row — a tone mark, the next words in bold, and at the right the
 * act's press (*Find the owner ›*, *Send for approval ›*) when the move is ours, else a quiet *Waiting
 * on the owner* tag. The press is drawn only when the host hands over `onAct`, so the History tab and
 * the Lien window read the same row with no press. The *Waiting on* words ride in the press's title,
 * and beside the words only when the move is not ours. The mini row keeps its one quiet line.
 *
 * Values in place (punch list #399, the first screen): every day the strip prints is drawn apart from the words
 * around it, bold with no press, because the app works each one out from the last day of work. That is each stop's
 * date, the days inside its two small lines, the verdict band's sentence and the calendar's captions. `Days` draws a
 * kernel's sentence that way (`lienDayValues` marks the days, `ValueSentence` draws them). The words are the
 * kernel's, untouched; a tooltip still reads them plain. The last day's own press is as it was.
 */

export type LienTimelineLayout = 'auto' | 'row' | 'list' | 'mini'

/** Below this many pixels the row becomes the list (about 75 px per step at seven steps). */
export const LIEN_TIMELINE_LIST_BELOW_PX = 520

type Tone = { ring: string; fill: string; ink: string; mark: string }

function toneFor(s: LienTimelineStep): Tone {
  switch (s.state) {
    case 'done':
      return { ring: 'var(--text-green-800)', fill: '#166534', ink: '#fff', mark: '✓' }
    case 'due':
      return (s.daysLeft ?? 99) <= 7
        ? { ring: 'var(--text-red-600)', fill: 'var(--bg-red-tint)', ink: 'var(--text-red-600)', mark: '!' }
        : { ring: 'var(--text-amber-800)', fill: 'var(--bg-amber-tint)', ink: 'var(--text-amber-800)', mark: '!' }
    case 'missed':
      return { ring: 'var(--text-red-600)', fill: '#dc2626', ink: '#fff', mark: '✗' }
    case 'blocked':
      return { ring: 'var(--border-strong)', fill: 'var(--bg-subtle)', ink: 'var(--text-muted)', mark: '–' }
    case 'undated':
      return { ring: 'var(--border-strong)', fill: 'var(--surface)', ink: 'var(--text-muted)', mark: '' }
    default:
      return { ring: 'var(--border-strong)', fill: 'var(--surface)', ink: 'var(--text-muted)', mark: '' }
  }
}

function wordsColor(s: LienTimelineStep): string {
  if (s.state === 'missed') return 'var(--text-red-600)'
  if (s.state === 'due') return (s.daysLeft ?? 99) <= 7 ? 'var(--text-red-600)' : 'var(--text-amber-800)'
  if (s.state === 'done' && s.kind !== 'last_work') return 'var(--text-green-800)'
  return 'var(--text-muted)'
}

/** The mini row has no room for a year: `Nov 16, 2027` → `Nov ’27`; `served Jul 16` → `Jul 16`. */
function miniDateWords(words: string): string {
  const m = /^(?:filed |served |sent )?([A-Z][a-z]{2}) (\d{1,2})(?:, (\d{2})(\d{2}))?$/.exec(words)
  if (!m) return words
  return m[3] ? `${m[1]} ’${m[4]}` : `${m[1]} ${m[2]}`
}

function nextColor(tone: LienTimeline['next']['tone']): string {
  return tone === 'red' ? 'var(--text-red-600)' : tone === 'amber' ? 'var(--text-amber-800)' : tone === 'green' ? 'var(--text-green-800)' : 'var(--text-strong)'
}

/** The verdict band's tint per tone (v2.4652) — the Next line's own colours, as a wash. */
function verdictBg(tone: LienTimeline['next']['tone']): string {
  return tone === 'red' ? 'var(--bg-red-tint)' : tone === 'amber' ? 'var(--bg-amber-tint)' : tone === 'green' ? 'var(--bg-green-tint)' : 'var(--bg-subtle)'
}

/** The band's mark per tone (v2.7321): the nodes' own marks, so red reads ✗, amber !, green ✓, quiet a dot. */
function verdictMark(tone: LienTimeline['next']['tone']): string {
  return tone === 'red' ? '✗' : tone === 'amber' ? '!' : tone === 'green' ? '✓' : '·'
}

const LABEL: CSSProperties = { color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }
/** Read by a screen reader, drawn to nobody. */
const HIDDEN: CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }

/** A kernel's sentence with its days drawn as values (punch list #399): bold, apart from the words. `whole` keeps each date on one line first, as the steps' small lines always have (`keepDatesWhole`). */
function Days({ text, whole = false }: { text: string; whole?: boolean }) {
  return <ValueSentence<LienDayValueKind> text={lienDayValues(whole ? keepDatesWhole(text) : text)} values={WHOLE_VALUES} />
}

/** A value never breaks across two lines: `Jan 15, 2027` and `35 days` wrap before them, never inside. */
const wholeValue = (text: string) => (
  <WorkedOutValue>
    <span style={{ whiteSpace: 'nowrap' }}>{text}</span>
  </WorkedOutValue>
)
const WHOLE_VALUES: Record<LienDayValueKind, (text: string) => ReactNode> = { day: wholeValue, month: wholeValue, days: wholeValue }

/**
 * A stop's date line. With a day in it, the day is the value and a word in front of it (*filed*, *reply by*) is a
 * quiet word. With none (`—`, *now*, *when paid*, *4 windows closed*) the line reads as it always has.
 */
function DateLine({ s, style }: { s: LienTimelineStep; style: CSSProperties }) {
  if (lienHasDayValue(s.dateWords)) {
    return (
      <span data-lien-timeline-date style={{ ...style, fontWeight: 400, color: 'var(--text-muted)' }}>
        <Days text={s.dateWords} />
      </span>
    )
  }
  return <span data-lien-timeline-date style={{ ...style, fontWeight: 700, color: s.state === 'undated' || s.state === 'blocked' ? 'var(--text-muted)' : 'var(--text-strong)' }}>{s.dateWords}</span>
}

/** One stop's node, exported for the stop window's folded dots (v2.4806). */
export function LienTimelineNode({ s, size }: { s: LienTimelineStep; size: number }) {
  return <Node s={s} size={size} />
}

function Node({ s, size }: { s: LienTimelineStep; size: number }) {
  const t = toneFor(s)
  if (s.fold) {
    // Several closed months as one node (v2.4111): three overlapping discs say "folded" before any word does; the badge says how many.
    const disc = (left: number, opacity: number): CSSProperties => ({ position: 'absolute', left, top: 0, width: size, height: size, borderRadius: '50%', background: t.ring, opacity })
    return (
      <span aria-hidden data-lien-timeline-fold style={{ position: 'relative', display: 'inline-block', width: size + 10, height: size, flex: 'none', zIndex: 1 }}>
        <span style={disc(0, 0.3)} />
        <span style={disc(5, 0.55)} />
        <span
          style={{
            position: 'absolute',
            left: 10,
            top: 0,
            width: size,
            height: size,
            borderRadius: '50%',
            border: `2px solid ${t.ring}`,
            background: t.fill,
            color: t.ink,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: size <= 12 ? 8 : 9,
            fontWeight: 800,
            lineHeight: 1,
            boxSizing: 'border-box',
          }}
        >
          {t.mark}
        </span>
        <span
          data-lien-timeline-fold-count
          style={{ position: 'absolute', top: -7, right: -9, minWidth: 14, height: 14, borderRadius: 999, background: 'var(--text-strong)', color: 'var(--surface)', fontSize: 9, fontWeight: 800, lineHeight: '14px', textAlign: 'center', padding: '0 3px' }}
        >
          {s.fold.count}
        </span>
      </span>
    )
  }
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: s.kind === 'demand' || s.kind === 'courtesy' ? 3 : '50%',
        border: `2px ${s.state === 'undated' ? 'dashed' : 'solid'} ${t.ring}`,
        background: t.fill,
        color: t.ink,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: size <= 12 ? 8 : 9,
        fontWeight: 800,
        lineHeight: 1,
        flex: 'none',
        position: 'relative',
        zIndex: 1,
      }}
    >
      {t.mark}
    </span>
  )
}

/** A folded node's words (v2.4111): `3 noted · 1 to note` — the part still owed reads amber, the rest in the step's colour. */
function FoldWords({ s }: { s: LienTimelineStep }) {
  const parts = s.words.split(' · ')
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {i > 0 ? ' · ' : ''}
          <span style={/to note/.test(part) ? { color: 'var(--text-amber-800)', fontWeight: 700 } : undefined}>{part}</span>
        </span>
      ))}
    </>
  )
}

/** The hover on a folded node: the node's line, then one line per month (v2.4111). */
function foldTitle(s: LienTimelineStep, todayYmd: string): string {
  const head = `${s.label} · ${s.dateWords} · ${s.words}`
  if (!s.fold) return head
  return [head, ...s.fold.steps.map((f) => `${f.label} · closed ${lienDateWords(f.date, todayYmd)} · ${f.words}`)].join('\n')
}

/** The months a folded node holds, fanned open under the strip (v2.4111). */
function FoldTray({ s, todayYmd }: { s: LienTimelineStep; todayYmd: string }) {
  if (!s.fold) return null
  return (
    <div data-lien-timeline-fold-tray style={{ margin: '0.35rem 0 0.2rem', padding: '0.5rem 0.7rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-subtle)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.4rem 0.9rem', fontSize: '0.75rem', lineHeight: 1.35 }}>
      {s.fold.steps.map((f) => (
        <div key={f.key} data-lien-timeline-step={f.key}>
          <div style={{ fontWeight: 700, color: 'var(--text-red-600)' }}>{f.label}</div>
          <div style={{ color: 'var(--text-muted)' }}>closed <WorkedOutValue>{lienDateWords(f.date, todayYmd)}</WorkedOutValue></div>
          <div style={{ color: / not noted/.test(f.words) ? 'var(--text-amber-800)' : 'var(--text-700)', fontWeight: / not noted/.test(f.words) ? 700 : 400 }}>{f.words.replace(/^window closed · ?/, '') || 'window closed'}</div>
        </div>
      ))}
    </div>
  )
}

/** The pill's word and tint per move: ours reads in the link blue, the GC in violet, the owner in amber, the county and counsel in quiet grey. */
function moveLook(move: LienTimelineMove, voice: LienTimelineVoice = 'office'): { word: string; color: string; background: string; border: string } {
  switch (move) {
    case 'ours':
      return { word: voice === 'firm' ? 'the office' : 'ours', color: 'var(--text-link)', background: 'var(--bg-blue-tint)', border: 'transparent' }
    case 'gc':
      return { word: 'the GC', color: 'var(--text-violet-700)', background: 'var(--bg-subtle)', border: 'var(--border)' }
    case 'owner':
      return { word: 'the owner', color: 'var(--text-amber-800)', background: 'var(--bg-amber-tint)', border: 'transparent' }
    case 'county':
      return { word: 'county', color: 'var(--text-700)', background: 'var(--bg-subtle)', border: 'var(--border)' }
    case 'bank':
      // A release that waits on a check (v2.9092): the bank's, in the amber of a thing that is not ours to hurry.
      return { word: 'the bank', color: 'var(--text-amber-800)', background: 'var(--bg-amber-tint)', border: 'transparent' }
    default:
      return { word: voice === 'firm' ? 'you' : 'counsel', color: 'var(--text-700)', background: 'var(--bg-subtle)', border: 'var(--border)' }
  }
}

function MovePill({ move, voice, style }: { move: LienTimelineMove; voice?: LienTimelineVoice; style?: CSSProperties }) {
  const l = moveLook(move, voice)
  return (
    <span data-lien-timeline-move={move} style={{ display: 'inline-block', fontSize: '0.58rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '0 5px', borderRadius: 999, lineHeight: '14px', whiteSpace: 'nowrap', color: l.color, background: l.background, border: `1px solid ${l.border}`, ...style }}>
      {l.word}
    </span>
  )
}

/** Whose words the strip speaks (punch list #85, item 3): the office's own, or the law firm's on its portal (`lienFirmNext`). */
export type LienTimelineVoice = 'office' | 'firm'

export type LienTimelineStripProps = {
  timeline: LienTimeline
  /** `firm` on the law firm's page: *the office* for *us*, *you* for counsel, no office screen named. */
  voice?: LienTimelineVoice
  layout?: LienTimelineLayout
  /** A dashed step's door — `contract_end` opens Edit Job on the contract row; the desk passes it only once the job carries that field (v2.3753). */
  onDoor?: (door: NonNullable<LienTimelineStep['door']>) => void
  /** Whether to draw the Next line (the row and list do; a list of jobs prints it in its own column). */
  withNext?: boolean
  /** Force a view instead of the remembered one (tests, print); the switch hides when set. */
  view?: LienTimelineView
  /** Where the remembered view lives (v2.6104): the Lien window's choice, or the Legal desk's, which opens on Windows. */
  viewScope?: LienTimelineViewScope
  /** The pane draws the Steps · Windows switch itself, on its title line (v2.7317, `LienTimelineViewSwitch`); the box then keeps no copy. */
  switchOutside?: boolean
  /** The one door to the next step (v2.4693): the Lien window's button, drawn at the verdict band's right so the step is said once. */
  nextDoor?: ReactNode
  /**
   * The last day of work's door (v2.4735), on its own line under the LAST WORK stop since v2.7684: *change ›*, or *set the day ›* over a
   * stand-in month (`lienLastWorkDoorWords`). The Lien window opens its last-day line; the Lien desk's panes open the window that sets the day
   * (`LienLastWorkDayWindow`). Handed only to a person who may change the day (`lienLastWorkDoorOffered`).
   */
  onChangeLastWork?: () => void
  /** A stop's paper (v2.4793): with it, every stop's title is a door, and a press hands the step over — the host opens `LienStopPaperWindow`. */
  onOpenStep?: (step: LienTimelineStep) => void
  /** The stop a window is open on (v2.4806): its node wears a blue ring — *this preview*. */
  lit?: string | null
  /** What blocks the lit stop (v2.4806): a red chip under it — *✗ owner of record missing*. */
  blocked?: { key: string; words: string } | null
  /** The band's press (v2.7321): the host maps the kernel's act to its own door. Without it the band is words alone. */
  onAct?: (act: LienNextActDoor) => void
  /** The host's own act in the kernel's place (v2.7321): the leader approves what the office sends for approval; the office waits on him. */
  act?: LienNextAct | null
  style?: CSSProperties
}

export default function LienTimelineStrip({ timeline, voice = 'office', layout: layoutProp = 'auto', onDoor, withNext = true, view: viewProp, viewScope = 'window', switchOutside = false, nextDoor, onChangeLastWork, onOpenStep, lit = null, blocked = null, onAct, act: actProp, style }: LienTimelineStripProps) {
  const { steps, todayIndex, kindUnknown } = timeline
  const next = voice === 'firm' ? { ...timeline.next, ...lienFirmNext(timeline.next) } : timeline.next
  const waiting = voice === 'firm' ? lienFirmWaitingOn(timeline) : timeline.waitingOn ? { who: lienMoveWords(timeline.waitingOn.who), words: timeline.waitingOn.words } : null
  const rememberedView = useLienTimelineView(viewScope)
  const n = Math.max(1, steps.length)
  const hostRef = useRef<HTMLDivElement | null>(null)
  const [narrow, setNarrow] = useState(false)
  // Which folded node is fanned open (v2.4111); the mini row never fans.
  const [openFold, setOpenFold] = useState<string | null>(null)
  const openFoldStep = steps.find((s) => s.key === openFold && s.fold) ?? null
  // The stop's title (v2.4793): a door to its paper when the host opens one, else the plain label.
  const stopLabel = (s: LienTimelineStep, labelStyle: CSSProperties) =>
    onOpenStep ? (
      <button type="button" className="lienStopDoor" data-lien-timeline-stop-door={s.key} onClick={() => onOpenStep(s)} title={`What this stop sends — ${s.label}`} style={labelStyle}>
        {s.label}
      </button>
    ) : (
      <span style={labelStyle}>{s.label}</span>
    )
  // The lit stop's node (v2.4806): a blue ring says *this preview is here*.
  const node = (s: LienTimelineStep, size: number) =>
    lit === s.key ? (
      <span data-lien-timeline-lit style={{ display: 'inline-flex', borderRadius: '50%', boxShadow: '0 0 0 3px var(--surface), 0 0 0 5px var(--text-link)', flex: 'none' }}>
        <Node s={s} size={size} />
      </span>
    ) : (
      <Node s={s} size={size} />
    )
  const blockedChip = (s: LienTimelineStep) =>
    blocked && blocked.key === s.key ? (
      <span data-lien-timeline-blocked style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 3, padding: '1px 7px', borderRadius: 999, background: 'var(--bg-red-tint)', border: '1px solid var(--border-red)', color: 'var(--text-red-700)', fontSize: '0.62rem', fontWeight: 700, whiteSpace: 'nowrap', textTransform: 'none', letterSpacing: 0 }}>
        ✗ {blocked.words}
      </span>
    ) : null
  // The last day's press (v2.7684): its own line under the LAST WORK stop, in the strip's link type; a phone's pane grows it a thumb tall (the stylesheet).
  const lastWorkDoor = (s: LienTimelineStep) =>
    s.kind === 'last_work' && onChangeLastWork ? (
      <button type="button" data-lien-timeline-last-work-door onClick={onChangeLastWork} title="Set the last day of work, with a reason" style={{ border: 'none', background: 'none', color: 'var(--text-link)', font: 'inherit', fontSize: 'inherit', fontWeight: 600, cursor: 'pointer', padding: 0, whiteSpace: 'nowrap' }}>
        {lienLastWorkDoorWords(lienLastWorkStepIsStandIn(s))}
      </button>
    ) : null
  const foldDoor = (s: LienTimelineStep) =>
    s.fold ? (
      <button
        type="button"
        data-lien-timeline-fold-door
        aria-expanded={openFold === s.key}
        onClick={() => setOpenFold((cur) => (cur === s.key ? null : s.key))}
        style={{ border: 'none', background: 'none', color: 'var(--text-link)', font: 'inherit', fontSize: 'inherit', fontWeight: 600, cursor: 'pointer', padding: 0 }}
      >
        {openFold === s.key ? 'hide the months' : 'show the months ›'}
      </button>
    ) : null
  useEffect(() => {
    if (layoutProp !== 'auto') return
    const el = hostRef.current
    if (!el) return
    const read = () => setNarrow(el.getBoundingClientRect().width < LIEN_TIMELINE_LIST_BELOW_PX)
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [layoutProp])
  const layout: Exclude<LienTimelineLayout, 'auto'> = layoutProp === 'auto' ? (narrow ? 'list' : 'row') : layoutProp
  const view: LienTimelineView = layout === 'mini' ? 'steps' : viewProp ?? rememberedView
  // The switch sits in the box's corner unless the pane lifts it to its title line (v2.7317, `switchOutside`), where `LienTimelineViewSwitch` draws it.
  const switchRow = layout === 'mini' || viewProp || switchOutside ? null : <ViewSwitch view={view} scope={viewScope} />
  // The verdict band (v2.4652): Next on the path, its aside and Waiting on, ABOVE the drawing on the
  // row, the list and the calendar. The mini row keeps the one quiet line under its rail.
  const mini = layout === 'mini'
  // The band's act (v2.7321): the host's own when it hands one over, else the kernel's; a press only with a handler.
  const act: LienNextAct = actProp ?? next.act
  const ours = waiting != null && (waiting.who === 'us' || waiting.who === 'the office')
  const pressable = onAct != null && act.kind !== 'none'
  // Whose move, for the quiet tag: the host's words, the act's move in this voice, else the kernel's Waiting on when it is not ours.
  const waitingTag = act.kind === 'none' ? act.words ?? (act.waiting ? `Waiting on ${moveLook(act.waiting, voice).word}` : waiting && !ours ? `Waiting on ${waiting.who}` : '') : ''
  const nextWords = (
    <div data-lien-timeline-next style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.5rem', alignItems: 'baseline', fontSize: '0.8125rem', paddingTop: mini ? '0.35rem' : 0 }}>
      <span style={LABEL}>Next on the path</span>
      <strong style={{ color: nextColor(next.tone), fontSize: mini ? undefined : '0.875rem' }}><Days text={next.words} /></strong>
      {next.aside ? <span style={{ color: 'var(--text-muted)' }}><Days text={next.aside} /></span> : null}
      {view === 'windows' && timeline.windowsAside ? <span data-lien-timeline-windows-aside style={{ color: 'var(--text-muted)' }}><Days text={timeline.windowsAside} /></span> : null}
      {kindUnknown ? <span style={{ color: 'var(--text-amber-800)' }}>{LIEN_KIND_UNKNOWN_WORDS}</span> : null}
    </div>
  )
  // The verdict as one row (v2.7321): the mark, the words, then the press or the tag at the right. The old label-and-sentence rows are the mini row's alone.
  const verdictWords = (
    <div data-lien-timeline-next style={{ display: 'flex', flexWrap: 'wrap', gap: '0.15rem 0.45rem', alignItems: 'baseline', fontSize: '0.8125rem', minWidth: 0, flex: '1 1 16rem' }}>
      {/* The label is read, not seen (v2.7321): a screen reader still hears what the row is. */}
      <span style={HIDDEN}>Next on the path</span>
      <strong style={{ color: nextColor(next.tone), fontSize: '0.9rem', lineHeight: 1.3 }}>
        {/* The mark leads the words inside one run, so a narrow band wraps the words after it and never strands it on a line of its own. */}
        <span aria-hidden data-lien-timeline-mark style={{ fontWeight: 800, marginRight: '0.4em' }}>{verdictMark(next.tone)}</span>
        <Days text={next.words} />
      </strong>
      {next.aside ? <span style={{ color: 'var(--text-muted)' }}><Days text={next.aside} /></span> : null}
      {/* Whose move and for what: beside the words when the move is not ours, or when no press can carry it in its title (the History tab, the Lien window). */}
      {waiting && (!ours || !pressable) ? <span data-lien-timeline-waiting style={{ color: 'var(--text-muted)' }}>Waiting on {waiting.who} — <Days text={waiting.words} /></span> : null}
      {view === 'windows' && timeline.windowsAside ? <span data-lien-timeline-windows-aside style={{ color: 'var(--text-muted)' }}><Days text={timeline.windowsAside} /></span> : null}
      {kindUnknown ? <span style={{ color: 'var(--text-amber-800)' }}>{LIEN_KIND_UNKNOWN_WORDS}</span> : null}
    </div>
  )
  const verdictRight = pressable ? (
    <button
      type="button"
      data-lien-timeline-act={act.kind}
      onClick={() => onAct(act.kind as LienNextActDoor)}
      title={waiting && ours ? `Waiting on ${waiting.who} — ${waiting.words}` : undefined}
      style={{ flex: 'none', marginLeft: 'auto', border: `1px solid ${nextColor(next.tone)}`, borderRadius: 999, background: 'var(--surface)', color: nextColor(next.tone), font: 'inherit', fontSize: '0.8125rem', fontWeight: 700, lineHeight: 1.2, padding: '0.3rem 0.75rem', cursor: 'pointer', whiteSpace: 'nowrap' }}
    >
      {(act as { label: string }).label}
    </button>
  ) : waitingTag ? (
    <span data-lien-timeline-waiting-tag title={waiting && !ours ? waiting.words : undefined} style={{ flex: 'none', marginLeft: 'auto', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 999, padding: '0.2rem 0.6rem', background: 'var(--surface)', whiteSpace: 'nowrap' }}>
      {waitingTag}
    </span>
  ) : null
  const nextLine = !withNext ? null : mini ? nextWords : (
    <div data-lien-timeline-verdict data-tone={next.tone} data-lien-timeline-verdict-act={act.kind} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem 1rem', flexWrap: 'wrap', padding: '0.5rem 0.7rem', marginBottom: '0.55rem', border: '1px solid var(--border)', borderRadius: 8, background: verdictBg(next.tone) }}>
      {verdictWords}
      {nextDoor ? <div data-lien-timeline-verdict-door style={{ flex: 'none', marginLeft: 'auto' }}>{nextDoor}</div> : verdictRight}
    </div>
  )

  if (view === 'windows') {
    return (
      <div ref={hostRef} data-lien-timeline data-layout={layout} data-view="windows" style={{ display: 'grid', gap: 0, minWidth: 0, ...style }}>
        {switchRow}
        {nextLine}
        <WindowsChart timeline={timeline} onDoor={onDoor} voice={voice} />
      </div>
    )
  }

  if (layout === 'list') {
    return (
      <div ref={hostRef} data-lien-timeline data-layout="list" data-view="steps" style={{ display: 'grid', gap: 0, ...style }}>
        {switchRow}
        {nextLine}
        <div style={{ position: 'relative', display: 'grid', gap: 0 }}>
          <span aria-hidden style={{ position: 'absolute', left: 7, top: 8, bottom: 8, width: 2, background: 'var(--border-strong)' }} />
          {steps.map((s, i) => (
            <div key={s.key} data-lien-timeline-step={s.key} style={{ display: 'grid', gridTemplateColumns: '16px minmax(0, 1fr)', gap: '0 0.6rem', alignItems: 'start', padding: '0.28rem 0', borderTop: i === todayIndex && i > 0 ? '2px dashed var(--text-link)' : 'none', position: 'relative' }}>
              {i === todayIndex && i > 0 ? <span style={{ position: 'absolute', right: 0, top: -9, fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-link)', background: 'var(--surface)', padding: '0 4px' }}>today</span> : null}
              {node(s, 16)}
              <div style={{ minWidth: 0, fontSize: '0.8125rem', lineHeight: 1.3 }}>
                {s.move ? <MovePill move={s.move} voice={voice} style={{ marginRight: '0.4rem', verticalAlign: 1 }} /> : null}
                {stopLabel(s, { fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--text-muted)' })}
                <DateLine s={s} style={{ margin: '0 0.4rem', fontVariantNumeric: 'tabular-nums' }} />
                {s.opensWords ? <span data-lien-timeline-opens style={{ color: 'var(--text-green-800)', fontWeight: 600, marginRight: '0.4rem' }}><Days whole text={s.opensWords} /> ·</span> : null}
                <span style={{ color: wordsColor(s) }}>{s.fold ? <FoldWords s={s} /> : <Days whole text={s.words} />}</span>
                {s.fold ? <span style={{ marginLeft: '0.4rem', fontSize: '0.75rem' }}>{foldDoor(s)}</span> : null}
                {s.door && onDoor ? (
                  <button type="button" onClick={() => onDoor(s.door!)} style={{ marginLeft: '0.4rem', border: 'none', background: 'none', color: 'var(--text-link)', font: 'inherit', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}>
                    set the date ›
                  </button>
                ) : null}
                {lastWorkDoor(s) ? <div style={{ fontSize: '0.75rem' }}>{lastWorkDoor(s)}</div> : null}
              </div>
            </div>
          ))}
        </div>
        {openFoldStep ? <FoldTray s={openFoldStep} todayYmd={timeline.todayYmd} /> : null}
      </div>
    )
  }

  const nodeSize = mini ? 12 : 14
  const railTop = mini ? 5 : 6
  return (
    <div ref={hostRef} data-lien-timeline data-layout={layout} data-view="steps" style={{ display: 'grid', gap: 0, minWidth: 0, ...style }}>
      {switchRow}
      {mini ? null : nextLine}
      <div style={{ position: 'relative', padding: mini ? '0 4px' : '0 6px' }}>
        <span aria-hidden style={{ position: 'absolute', left: `calc(${100 / n / 2}% + 2px)`, right: `calc(${100 / n / 2}% + 2px)`, top: railTop, height: 2, background: 'var(--border-strong)' }} />
        {todayIndex > 0 && todayIndex < n ? (
          <span aria-hidden title="today" style={{ position: 'absolute', left: `${(todayIndex / n) * 100}%`, top: mini ? -3 : -4, height: mini ? 18 : 22, width: 0, borderLeft: '2px dashed var(--text-link)' }}>
            {mini ? null : <span style={{ position: 'absolute', top: -2, left: 5, fontSize: '0.6rem', fontWeight: 700, color: 'var(--text-link)', whiteSpace: 'nowrap' }}>today</span>}
          </span>
        ) : null}
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, position: 'relative' }}>
          {steps.map((s) => (
            <div key={s.key} data-lien-timeline-step={s.key} title={s.fold ? foldTitle(s, timeline.todayYmd) : `${s.label}${s.dateWords ? ` · ${s.dateWords}` : ''}${s.words ? ` · ${s.words}` : ''}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '0 2px', minWidth: 0, fontSize: mini ? '0.68rem' : '0.72rem', lineHeight: 1.25, height: '100%' }}>
              {node(s, nodeSize)}
              {mini ? null : stopLabel(s, { marginTop: 3, fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.03em', textTransform: 'uppercase', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' })}
              {!mini && s.opensWords ? <span data-lien-timeline-opens style={{ color: 'var(--text-green-800)', fontWeight: 600, maxWidth: '100%' }}><Days whole text={s.opensWords} /></span> : null}
              {mini ? (
                <span style={{ marginTop: 2, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: s.state === 'undated' || s.state === 'blocked' ? 'var(--text-muted)' : 'var(--text-strong)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{miniDateWords(s.dateWords)}</span>
              ) : (
                <DateLine s={s} style={{ marginTop: 1, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }} />
              )}
              {mini ? null : (
                <span style={{ color: wordsColor(s), maxWidth: '100%' }}>
                  {s.fold ? <FoldWords s={s} /> : <Days whole text={s.words} />}
                  {s.fold ? (
                    <>
                      <br />
                      {foldDoor(s)}
                    </>
                  ) : null}
                  {s.door && onDoor ? (
                    <>
                      {' '}
                      <button type="button" onClick={() => onDoor(s.door!)} style={{ border: 'none', background: 'none', color: 'var(--text-link)', font: 'inherit', fontSize: 'inherit', fontWeight: 600, cursor: 'pointer', padding: 0 }}>
                        set the date ›
                      </button>
                    </>
                  ) : null}
                </span>
              )}
              {mini ? null : lastWorkDoor(s)}
              {!mini && s.move ? <MovePill move={s.move} voice={voice} style={{ marginTop: 'auto', position: 'relative', top: 4 }} /> : null}
              {mini ? null : blockedChip(s)}
            </div>
          ))}
        </div>
        {!mini && openFoldStep ? <FoldTray s={openFoldStep} todayYmd={timeline.todayYmd} /> : null}
      </div>
      {mini ? nextLine : null}
    </div>
  )
}

/** The corner switch (v2.3815): Steps is today's strip, Windows the calendar of first and last days. */
/**
 * The Steps · Windows switch on its own (v2.7317): the Lien desk's panes draw it on the job's title line, at the right,
 * and pass `switchOutside` to the strip so the box keeps no second copy. The same remembered view, the same scope.
 */
export function LienTimelineViewSwitch({ scope = 'window' }: { scope?: LienTimelineViewScope }) {
  const view = useLienTimelineView(scope)
  return <ViewSwitch view={view} scope={scope} bare />
}

function ViewSwitch({ view, scope, bare = false }: { view: LienTimelineView; scope: LienTimelineViewScope; bare?: boolean }) {
  const btn = (v: LienTimelineView, label: string, title: string) => (
    <button
      type="button"
      aria-pressed={view === v}
      data-lien-timeline-view={v}
      onClick={() => setLienTimelineView(v, scope)}
      title={title}
      style={{ padding: '1px 9px', border: 'none', background: view === v ? '#2563eb' : 'var(--surface)', color: view === v ? '#fff' : 'var(--text-700)', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer', lineHeight: '18px' }}
    >
      {label}
    </button>
  )
  const group = (
    <div role="group" aria-label="Timeline view" data-lien-timeline-switch style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 6, overflow: 'hidden' }}>
      {btn('steps', 'Steps', 'Each paper as a step, dated by its last day')}
      {btn('windows', 'Windows', 'Each paper as a window on one calendar, from the first day it can go out to the last, the closed ones too — remembered on this device')}
    </div>
  )
  if (bare) return group
  return <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.3rem' }}>{group}</div>
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

type BarTone = 'amber' | 'green' | 'violet' | 'closed' | 'ghost'

type WindowRow =
  | {
      key: string
      label: string
      sub: string
      kind: 'bar'
      start: string
      end: string
      tone: BarTone
      /** Dashed: a window that opens on another paper (the lien on the notice's mailing). */
      waits: boolean
      /** Hatch the days from `start` to here — the days already spent of an open window. */
      hatchTo: string
      /** The words under the bar, from its first day. */
      caption: string
      captionTone: 'red' | 'amber' | 'green' | 'violet' | 'muted'
      /** A small chip after the caption — `not noted`. */
      chip: string
      title: string
      /** The row's name reads muted — a step that cannot happen. */
      dim: boolean
    }
  | { key: string; label: string; sub: string; kind: 'text'; words: string; tone: 'muted' | 'red' | 'green'; door: LienTimelineStep['door']; undated: boolean }

function spanWords(from: string, to: string, todayYmd: string): string {
  return `${lienDateWords(from, todayYmd)} → ${lienDateWords(to, todayYmd)}`
}

/** A closed month's own words after `window closed` — `noted`, `not noted`, `dated from creation`; '' when none. */
function closedRest(words: string): string {
  return words.replace(/^window closed(?: · )?/, '')
}

/** A closed § 53.056 month as a bar struck at its last day (v2.4652) — the fact, not a footnote. */
function closedNoticeRow(s: LienTimelineStep, todayYmd: string): WindowRow | null {
  if (!s.opensOn || !s.date) return null
  const rest = closedRest(s.words)
  const notNoted = / ?not noted/.test(rest)
  const more = rest.split(' · ').filter((p) => p && !/not noted/.test(p))
  return {
    key: s.key,
    label: s.label,
    sub: 'closed',
    kind: 'bar',
    start: s.opensOn,
    end: s.date,
    tone: 'closed',
    waits: false,
    hatchTo: '',
    caption: [`open ${spanWords(s.opensOn, s.date, todayYmd)} · closed, nothing sent`, ...more].join(' · '),
    captionTone: notNoted ? 'red' : 'muted',
    chip: notNoted ? 'not noted' : '',
    title: `${s.label} · closed ${lienDateWords(s.date, todayYmd)} · ${s.words}`,
    dim: true,
  }
}

const AFTER_FILING = new Set<LienTimelineStepKind>(['serve', 'hold', 'suit', 'release'])

/** The kernel's steps as calendar rows (v2.4652): every window a bar, the closed ones too; a step with no window a line of words; the papers that follow a filing one quiet sentence. */
function windowRows(timeline: LienTimeline): { rows: WindowRow[]; after: string } {
  const { todayYmd, lienGone } = timeline
  const rows: WindowRow[] = []
  const also: string[] = []
  // The last day of the latest closed notice — where a blocked lien's ghost window would have begun.
  let lastClosed = ''
  const undatedText = (s: LienTimelineStep, label: string): WindowRow => ({ key: s.key, label, sub: '', kind: 'text', words: s.words, tone: 'muted', door: s.door, undated: true })
  for (const s of timeline.steps) {
    if (s.fold) {
      // Up to three closed months get a bar each; more fold into one bar across the run, with the fold's own count.
      if (s.fold.count <= 3) {
        for (const f of s.fold.steps) {
          const r = closedNoticeRow(f, todayYmd)
          if (r) rows.push(r)
          if (f.date > lastClosed) lastClosed = f.date
        }
      } else {
        const first = s.fold.steps[0]
        const last = s.fold.steps[s.fold.steps.length - 1]
        if (first && last && first.opensOn && last.date) {
          rows.push({ key: s.key, label: s.label, sub: 'closed', kind: 'bar', start: first.opensOn, end: last.date, tone: 'closed', waits: false, hatchTo: '', caption: [`open ${spanWords(first.opensOn, last.date, todayYmd)}`, s.dateWords, ...s.words.split(' · ').filter((p) => p && !/to note/.test(p))].join(' · '), captionTone: s.fold.unnoted ? 'red' : 'muted', chip: s.fold.unnoted ? `${s.fold.unnoted} to note` : '', title: foldTitle(s, todayYmd), dim: true })
        }
        if (last && last.date > lastClosed) lastClosed = last.date
      }
      continue
    }
    if (s.kind === 'notice' && s.monthKey && s.opensOn && s.date) {
      if (s.state === 'due') {
        const span = lienWindowSpan(s.opensOn, s.date, todayYmd)
        rows.push({ key: s.key, label: s.label, sub: '', kind: 'bar', start: s.opensOn, end: s.date, tone: 'amber', waits: false, hatchTo: todayYmd, caption: [`open ${spanWords(s.opensOn, s.date, todayYmd)}`, span ? `${span.leftDays} of ${span.totalDays} days left` : '', s.words].filter(Boolean).join(' · '), captionTone: 'amber', chip: '', title: [s.opensWords, `mail by ${s.dateWords}`, s.words].filter(Boolean).join(' · '), dim: false })
      } else if (s.state === 'done') {
        rows.push({ key: s.key, label: s.label, sub: '', kind: 'bar', start: s.opensOn, end: s.date, tone: 'green', waits: false, hatchTo: '', caption: s.words, captionTone: 'green', chip: '', title: `${s.words} · the window ran ${spanWords(s.opensOn, s.date, todayYmd)}`, dim: false })
      } else {
        const r = closedNoticeRow(s, todayYmd)
        if (r) rows.push(r)
        if (s.date > lastClosed) lastClosed = s.date
      }
      continue
    }
    if (s.kind === 'retainage' || s.kind === 'affidavit') {
      const name = s.kind === 'affidavit' ? '§ 53.052 lien' : s.label
      if (s.state === 'done') {
        rows.push({ key: s.key, label: name, sub: s.dateWords === '—' ? '' : s.dateWords, kind: 'text', words: s.words, tone: 'green', door: null, undated: false })
      } else if (s.state === 'undated' || !s.date) {
        rows.push(undatedText(s, name))
      } else if (s.state === 'blocked') {
        // The lien that cannot follow: a dotted ghost of the window it never got, no date printed.
        const from = lastClosed || todayYmd
        const start = from < s.date ? from : s.date
        rows.push({ key: s.key, label: name, sub: s.kind === 'affidavit' ? '↳ needs the notice above' : '', kind: 'bar', start, end: s.date, tone: 'ghost', waits: false, hatchTo: '', caption: start < s.date ? `blocked — it would have run ${spanWords(start, s.date, todayYmd)}, once the notice was mailed` : 'blocked — no notice went out', captionTone: 'muted', chip: '', title: s.words, dim: true })
      } else if (s.state === 'missed') {
        const start = s.opensOn || lastClosed
        if (start && start < s.date) {
          rows.push({ key: s.key, label: name, sub: 'closed', kind: 'bar', start, end: s.date, tone: 'closed', waits: false, hatchTo: '', caption: `open ${spanWords(start, s.date, todayYmd)} · ${s.words}`, captionTone: 'red', chip: '', title: `${name} · ${s.dateWords} · ${s.words}`, dim: true })
        } else {
          rows.push({ key: s.key, label: name, sub: s.dateWords, kind: 'text', words: s.words, tone: 'red', door: null, undated: false })
        }
      } else if (s.opensOn) {
        rows.push({ key: s.key, label: name, sub: '', kind: 'bar', start: s.opensOn, end: s.date, tone: s.kind === 'affidavit' ? 'violet' : 'amber', waits: false, hatchTo: s.kind === 'retainage' ? todayYmd : '', caption: [`open ${spanWords(s.opensOn, s.date, todayYmd)}`, s.kind === 'affidavit' ? `file by ${s.dateWords}` : `send by ${s.dateWords}`, s.words].filter(Boolean).join(' · '), captionTone: s.kind === 'affidavit' ? 'violet' : 'amber', chip: '', title: [s.opensWords, `last day ${s.dateWords}`, s.words].filter(Boolean).join(' · '), dim: false })
      } else {
        rows.push({ key: s.key, label: name, sub: s.kind === 'affidavit' ? '↳ after the notice above' : '', kind: 'bar', start: todayYmd, end: s.date, tone: 'violet', waits: true, hatchTo: '', caption: `${s.opensWords || 'opens later'} · by ${s.dateWords}`, captionTone: 'violet', chip: '', title: [s.opensWords, `last day ${s.dateWords}`, s.words].filter(Boolean).join(' · '), dim: false })
      }
      continue
    }
    if (s.kind === 'demand' || s.kind === 'courtesy') {
      rows.push({ key: s.key, label: s.label, sub: s.dateWords, kind: 'text', words: s.words, tone: s.state === 'done' ? 'green' : s.state === 'missed' ? 'red' : 'muted', door: null, undated: false })
      continue
    }
    if (s.kind === 'notice' || s.kind === 'last_work') continue
    if (AFTER_FILING.has(s.kind)) {
      if (s.state === 'due' || s.state === 'missed' || s.state === 'done') {
        rows.push({ key: s.key, label: s.label, sub: s.dateWords === '—' ? '' : s.dateWords, kind: 'text', words: s.words, tone: s.state === 'done' ? 'green' : s.state === 'missed' ? 'red' : 'muted', door: s.door, undated: false })
      } else {
        const date = s.date && s.dateWords !== '—' ? s.dateWords : ''
        const words = s.words === 'after filing' ? '' : s.words
        also.push([s.label, date, words].filter(Boolean).join(' · '))
      }
    }
  }
  const after = lienGone
    ? '§ 53.055 serve · § 53.158 suit follow a filing. None can follow on this job.'
    : also.length
      ? `After a filing: ${also.join(' · ')}.`
      : ''
  return { rows, after }
}

const BAR_TONE: Record<BarTone, { bg: string; line: string }> = {
  amber: { bg: 'var(--bg-amber-tint)', line: 'var(--text-amber-800)' },
  green: { bg: 'var(--bg-green-tint)', line: 'var(--text-green-800)' },
  violet: { bg: 'var(--bg-violet-100)', line: 'var(--text-violet-700)' },
  closed: { bg: 'var(--bg-subtle)', line: 'var(--text-red-600)' },
  ghost: { bg: 'transparent', line: 'var(--border-strong)' },
}

function captionColor(tone: Extract<WindowRow, { kind: 'bar' }>['captionTone']): string {
  return tone === 'red' ? 'var(--text-red-600)' : tone === 'amber' ? 'var(--text-amber-800)' : tone === 'green' ? 'var(--text-green-800)' : tone === 'violet' ? 'var(--text-violet-700)' : 'var(--text-muted)'
}

/** The calendar (v2.3815, redrawn v2.4652): each paper's first day to its last on one axis, today marked, the closed windows drawn too. */
function WindowsChart({ timeline, onDoor, voice }: { timeline: LienTimeline; onDoor?: LienTimelineStripProps['onDoor']; voice?: LienTimelineVoice }) {
  const { todayYmd } = timeline
  const { rows, after } = windowRows(timeline)
  // Whose move, by row key — the folded months' own steps included (their moves are null).
  const moveOf = (key: string): LienTimelineMove | null => {
    for (const s of timeline.steps) {
      if (s.key === key) return s.move ?? null
      if (s.fold) for (const f of s.fold.steps) if (f.key === key) return f.move ?? null
    }
    return null
  }
  const bars = rows.filter((r): r is Extract<WindowRow, { kind: 'bar' }> => r.kind === 'bar')
  const { first, last, ticks } = windowsAxis(todayYmd, bars)
  const total = Math.max(1, daysBetweenYmd(first, last) ?? 1)
  const pct = (ymd: string) => Math.max(0, Math.min(100, ((daysBetweenYmd(first, ymd) ?? 0) / total) * 100))
  const nameCol = 'minmax(110px, 30%)'
  const todayAt = pct(todayYmd)
  const legend: string[] = []
  if (bars.some((b) => b.tone === 'closed')) legend.push('▭ a window that closed')
  if (bars.some((b) => b.hatchTo && b.hatchTo > b.start)) legend.push('▨ days already gone')
  if (bars.some((b) => b.waits)) legend.push('┄ opens when the notice is mailed')
  if (bars.some((b) => b.tone === 'ghost')) legend.push('┈ a window that never opened')
  legend.push('│ today')
  return (
    <div data-lien-timeline-windows style={{ display: 'grid', gap: 0, fontSize: '0.75rem', minWidth: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: `${nameCol} minmax(0, 1fr)` }}>
        <span />
        <div data-lien-timeline-windows-axis style={{ position: 'relative', height: 26, borderBottom: '1px solid var(--border-strong)', color: 'var(--text-muted)', fontSize: '0.68rem' }}>
          {ticks.map((t) => (
            <span key={t} data-lien-timeline-windows-tick={t.slice(0, 7)} style={{ position: 'absolute', left: `${pct(t)}%`, bottom: 2, paddingLeft: 3, borderLeft: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{MONTH_SHORT[Number(t.slice(5, 7)) - 1]}</span>
          ))}
          {todayAt > 75 ? (
            <span data-lien-timeline-today-label style={{ position: 'absolute', left: `${todayAt}%`, top: 0, paddingLeft: 4, fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-link)', whiteSpace: 'nowrap', transform: 'translateX(-100%)' }}>today · {lienDateWords(todayYmd, todayYmd)}</span>
          ) : (
            // The words start at today's line when they fit. On a narrow strip they ran past the axis's right edge, so the lead before them gives way first, as a caption's does.
            <span data-lien-timeline-today-row style={{ position: 'absolute', top: 0, left: 0, right: 0, display: 'flex', minWidth: 0 }}>
              <span aria-hidden data-lien-timeline-today-lead style={{ flex: `0 1 ${todayAt}%`, minWidth: 0 }} />
              <span data-lien-timeline-today-label style={{ flex: '0 0 auto', maxWidth: '100%', paddingLeft: 4, fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-link)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', boxSizing: 'border-box' }}>today · {lienDateWords(todayYmd, todayYmd)}</span>
            </span>
          )}
        </div>
      </div>
      {rows.map((r) => (
        <div key={r.key} data-lien-timeline-window={r.key} data-lien-timeline-window-kind={r.kind === 'bar' ? r.tone : r.undated ? 'undated' : 'text'} style={{ display: 'grid', gridTemplateColumns: `${nameCol} minmax(0, 1fr)`, alignItems: 'center', minHeight: r.kind === 'bar' ? 48 : 36, borderBottom: '1px dashed var(--border)' }}>
          <div style={{ minWidth: 0, paddingRight: 6, lineHeight: 1.25 }}>
            <div style={{ fontWeight: 700, color: r.kind === 'bar' && r.dim ? 'var(--text-muted)' : 'var(--text-strong)' }}>{r.label}</div>
            {r.sub ? <div style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}><Days text={r.sub} /></div> : null}
            {moveOf(r.key) ? <MovePill move={moveOf(r.key)!} voice={voice} style={{ marginTop: 3 }} /> : null}
          </div>
          {r.kind === 'bar' ? (
            <div style={{ position: 'relative', height: 48 }}>
              <span aria-hidden data-lien-timeline-today style={{ position: 'absolute', left: `${todayAt}%`, top: 0, bottom: 0, borderLeft: '2px solid var(--text-link)', zIndex: 2 }} />
              <span
                title={r.title}
                style={{
                  position: 'absolute',
                  top: 9,
                  height: 14,
                  left: `${pct(r.start)}%`,
                  width: `${Math.max(1.5, pct(r.end) - pct(r.start))}%`,
                  borderRadius: 4,
                  border: `1px ${r.waits ? 'dashed' : r.tone === 'ghost' ? 'dotted' : 'solid'} ${BAR_TONE[r.tone].line}`,
                  background: r.waits ? 'transparent' : BAR_TONE[r.tone].bg,
                  boxSizing: 'border-box',
                  overflow: 'hidden',
                  opacity: r.tone === 'green' ? 0.75 : 1,
                }}
              >
                {r.hatchTo && r.hatchTo > r.start ? (
                  <span aria-hidden data-lien-timeline-hatch style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, ((pct(r.hatchTo) - pct(r.start)) / Math.max(0.1, pct(r.end) - pct(r.start))) * 100)}%`, background: `repeating-linear-gradient(135deg, color-mix(in srgb, ${BAR_TONE[r.tone].line} 40%, transparent) 0 3px, color-mix(in srgb, ${BAR_TONE[r.tone].line} 12%, transparent) 3px 6px)` }} />
                ) : null}
              </span>
              {r.tone === 'closed' ? (
                <span aria-hidden data-lien-timeline-struck style={{ position: 'absolute', top: 6, left: `${pct(r.end)}%`, marginLeft: -8, width: 16, height: 16, borderRadius: '50%', background: '#dc2626', color: '#fff', fontSize: 10, fontWeight: 800, lineHeight: '16px', textAlign: 'center', border: '2px solid var(--surface)', boxSizing: 'border-box', zIndex: 3 }}>
                  ✗
                </span>
              ) : null}
              {/* The caption starts where its bar starts, or ends at the column's end under a bar that starts late. On a narrow strip a caption from its bar's start ran past the column's right edge, since it was capped at the column's width from wherever it began. The lead before it now gives way first: the caption slides left only as far as it must, and is cut only when it is wider than the whole column. */}
              <span data-lien-timeline-caption-row={pct(r.start) > 55 ? 'end' : 'start'} style={{ position: 'absolute', top: 27, left: 0, right: 0, display: 'flex', justifyContent: pct(r.start) > 55 ? 'flex-end' : 'flex-start', minWidth: 0 }}>
                {pct(r.start) > 55 ? null : <span aria-hidden data-lien-timeline-caption-lead style={{ flex: `0 1 ${pct(r.start)}%`, minWidth: 0 }} />}
                <span
                  data-lien-timeline-caption
                  style={{ flex: '0 0 auto', maxWidth: '100%', minWidth: 0, fontSize: '0.7rem', lineHeight: 1.3, color: captionColor(r.captionTone), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  <Days text={r.caption} />
                  {r.chip ? <span data-lien-timeline-chip style={{ marginLeft: 6, fontSize: '0.62rem', fontWeight: 700, padding: '0 6px', borderRadius: 999, lineHeight: '15px', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', verticalAlign: 1 }}>{r.chip}</span> : null}
                </span>
              </span>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0.35rem 0', lineHeight: 1.3, color: r.tone === 'red' ? 'var(--text-red-600)' : r.tone === 'green' ? 'var(--text-green-800)' : 'var(--text-muted)' }}>
              {r.undated ? <span aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', border: '2px dashed var(--border-strong)', boxSizing: 'border-box', flex: 'none' }} /> : null}
              <span><Days text={r.words} /></span>
              {r.door && onDoor ? (
                <button type="button" onClick={() => onDoor(r.door!)} style={{ border: 'none', background: 'none', color: 'var(--text-link)', font: 'inherit', fontWeight: 600, cursor: 'pointer', padding: 0 }}>
                  set the date ›
                </button>
              ) : null}
            </div>
          )}
        </div>
      ))}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.2rem 0.9rem', color: 'var(--text-muted)', fontSize: '0.68rem', paddingTop: '0.4rem' }}>
        {after ? <span data-lien-timeline-windows-after><Days text={after} /></span> : <span />}
        <span data-lien-timeline-windows-legend style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.9rem' }}>
          {legend.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </span>
      </div>
    </div>
  )
}
