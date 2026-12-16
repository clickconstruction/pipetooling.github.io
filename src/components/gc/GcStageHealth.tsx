import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  stageHealth,
  type CalendarDay,
  type CalendarWeek,
  type StageCalendar,
  type HealthTab,
  type StageHealth,
  type TileState,
  weekIsQuiet,
  weekWorkingDays,
} from '../../lib/gc/stageHealth'
import type { GcProject, GcState } from '../../lib/gc/types'
import { shortDate, weekdayDate } from '../../lib/gc/words'
import { Btn, input } from './gcUi'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { LikelyFinish } from '../../lib/gc/schedule/likelyFinish'
import type { BarCaller } from '../../lib/gc/schedule/callList'
import { telHref } from '../../lib/gc/followUpSheet'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'

/**
 * GC mode, the real build, the Board's B2b-vii: the strip under a project's title that says how its stage is going,
 * from the design spike's `GcStageHealth.tsx` (the owner, 2026-10-04: "at the top of this page we should have some sort
 * of visual that describes the health of the stage"). The same shape in every stage: the verdict with its reason and
 * the one thing to do next, the stage's clock, one tile a trade, a few numbers. The kernel is main's `stageHealth`
 * (B2b-vi-a), read on the ring's own state (`ringState`, B2b-vi-c) so the strip and the ring give one answer.
 *
 * The real build's three changes: the next step presses only where the page can open its surface for this reader
 * (`onTab` answers which), words alone otherwise; **Set the start date** goes through the page's press
 * (`setGcProjectStartItem`, Get started's gate), unset for anyone else; the money's bars and numbers show only to
 * a reader who sees Our number (`moneyShown`), never to anyone else.
 */

const VERDICT: Record<StageHealth['verdict'], { words: string; bg: string; fg: string }> = {
  'on track': { words: 'On track', bg: 'var(--bg-green-tint)', fg: 'var(--text-green-700)' },
  watch: { words: 'Watch', bg: 'var(--bg-amber-tint)', fg: 'var(--text-amber-700)' },
  behind: { words: 'Behind', bg: 'var(--bg-red-tint)', fg: 'var(--text-red-700)' },
}

/** The tile colors: saturated on purpose, like the ring's, since they are status marks. */
const TILE: Record<TileState, string> = { good: '#22c55e', warn: '#f59e0b', bad: '#ef4444', ours: '#8b5cf6' }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The strip for one project. Nothing for a bid we lost or a closed job. */
export function GcStageHealth({
  state,
  project,
  canOpen,
  onTab,
  onSetStartDate,
  moneyShown,
  foot,
  likely,
  caller,
  onCall,
}: {
  state: GcState
  project: GcProject
  /** Whether the page can open this step's surface for this reader. False: the step is said with no press. */
  canOpen: (tab: HealthTab) => boolean
  onTab: (tab: HealthTab) => void
  /** Set the start date (`setGcProjectStartItem`), for whoever Get started lets set it. Unset: the date is asked in words only. */
  onSetStartDate?: (date: string) => Promise<void>
  /** The reader sees Our number: the money's bars and numbers show. */
  moneyShown: boolean
  /** The page's own line for the verdict band's foot: Bill day's, the money team's. */
  foot?: ReactNode
  /** The job's likely finish (punch list #505), read by the page so the Schedule window says the same range. Unset: not read. */
  likely?: LikelyFinish | null
  /** The company the lead names, as the call list reaches it. Unset: our own crew, or nobody to call. */
  caller?: BarCaller | null
  /** The call list's own Call was pressed: the page opens Follow up on that company, to log what they said. */
  onCall?: (partnerId: string) => void
}) {
  const health = useMemo(() => stageHealth(state, project, { likely: likely ?? null }), [state, project, likely])
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(900)
  // The calendar's key stays behind its Key link: a first-month aid. The trades' is the page's (PR 3).
  const [calKey, setCalKey] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 900))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  if (!health) return null
  const v = VERDICT[health.verdict]
  // The money's bars and numbers are Our number's readers' alone (the owner's: finances stay the money team's).
  const bars = health.bars.filter((b) => moneyShown || !b.money)
  const numbers = health.numbers.filter((n) => moneyShown || !n.money)
  return (
    <div ref={box} data-tour="gc-stage-health" style={{ marginTop: '0.25rem', display: 'grid', gap: '0.75rem', minWidth: 0 }}>
      {/* The verdict band (to-do #108, shape D, PR 2): the verdict and why, the one thing to do next, the numbers and the
          stage's bars in one block tinted by the verdict, so a Watch job looks different from an On track job before a
          word is read. The stage rail that stood above it is gone: the chip by the name and the Board's section say the stage. */}
      <div
        data-gc-verdict={health.verdict}
        style={{ borderLeft: `3px solid ${v.fg}`, background: v.bg, borderRadius: 8, padding: '0.6rem 0.85rem 0.7rem', display: 'grid', gap: '0.6rem', minWidth: 0 }}
      >
        <div style={{ display: 'flex', gap: '0.6rem 1rem', alignItems: 'flex-start', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'baseline', flex: '1 1 24rem', minWidth: 0 }}>
            <span style={{ padding: '0.15rem 0.65rem', borderRadius: 999, background: v.fg, color: '#fff', fontWeight: 800, fontSize: '0.8rem', whiteSpace: 'nowrap' }}>{v.words}</span>
            <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>{health.why}</span>
          </div>
          {health.next &&
            (canOpen(health.next.tab) ? (
              <Btn kind="primary" onClick={() => onTab(health.next?.tab ?? 'packages')} wrap>
                Next: {health.next.words} →
              </Btn>
            ) : (
              <span data-gc-health-next style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                Next: {health.next.words}
              </span>
            ))}
        </div>

        {/* A likely finish (punch list #505): the range beside the drawn day it argues with, then the one call that would
            bring it back. The office's alone: this strip is on no portal. */}
        {likely && <LikelyFinishLines likely={likely} caller={caller ?? null} {...(onCall ? { onCall } : {})} />}

        {/* A few numbers, up with the verdict they explain */}
        {numbers.length > 0 && (
          <div data-gc-health-numbers style={{ display: 'flex', gap: '0.6rem 1.75rem', flexWrap: 'wrap' }}>
            {numbers.map((n) => (
              <div key={n.label} style={{ display: 'grid', gap: '0.05rem', minWidth: 0 }}>
                <span style={{ fontSize: '0.68rem', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700 }}>{n.label}</span>
                <span
                  style={{
                    fontSize: '1.05rem',
                    fontWeight: 800,
                    fontVariantNumeric: 'tabular-nums',
                    color: n.tone === 'bad' ? 'var(--text-red-700)' : n.tone === 'warn' ? 'var(--text-amber-700)' : n.tone === 'good' ? 'var(--text-green-700)' : 'var(--text-base)',
                  }}
                >
                  {n.value}
                </span>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{n.note}</span>
              </div>
            ))}
          </div>
        )}

        {/* Work against time, money against work: the building stage's bars, the verdict's evidence */}
        {bars.length > 0 && (
          <div style={{ display: 'grid', gap: '0.45rem' }}>
            {bars.map((b) => (
              <div
                key={b.kind}
                style={{ display: 'grid', gridTemplateColumns: width < 560 ? '6.5rem minmax(0, 1fr) 6.5rem' : '9.5rem minmax(0, 1fr) 8.5rem', gap: '0.6rem', alignItems: 'center', fontSize: '0.82rem' }}
              >
                <span style={{ color: 'var(--text-muted)' }}>{b.label}</span>
                <span style={{ position: 'relative', height: 10, borderRadius: 999, background: 'var(--bg-muted)' }}>
                  <span
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: `${Math.min(100, Math.max(0, b.pct))}%`,
                      borderRadius: 999,
                      background: b.kind === 'work' || b.kind === 'paid' ? TILE.good : 'var(--text-blue-500)',
                      opacity: b.kind === 'time' ? 0.55 : 1,
                    }}
                  />
                  {b.mark !== undefined && (
                    <span
                      title={b.kind === 'work' ? `Planned for today: ${b.mark}%` : `Work in place: ${b.mark}%`}
                      style={{ position: 'absolute', top: -4, bottom: -4, width: 2, left: `${Math.min(100, Math.max(0, b.mark))}%`, background: 'var(--text-base)' }}
                    />
                  )}
                </span>
                <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{b.value}</span>
              </div>
            ))}
          </div>
        )}

        {/* The page's own line for the band's foot: Bill day's, for the money team. */}
        {foot}
      </div>

      {health.askStartDate && onSetStartDate && <SetStart onSet={onSetStartDate} today={state.today} projectId={project.id} />}

      <GcBand title="The clock" keyOn={calKey} onKey={() => setCalKey((on) => !on)}>
        <Calendar calendar={health.calendar} width={width} stage={project.stage} showKey={calKey} />
      </GcBand>

    </div>
  )
}

/**
 * A likely finish on the project's card (punch list #505, PR 3): one sentence under the verdict, the drawn day and
 * the range against the contract's day, then what would bring it back with the call list's own **Call**. Our own
 * crew is named with no Call. The three facts behind the range are the Schedule window's.
 */
function LikelyFinishLines({ likely, caller, onCall }: { likely: LikelyFinish; caller: BarCaller | null; onCall?: (partnerId: string) => void }) {
  const lead = likely.kind === 'range' ? likely.lead : null
  return (
    <div data-gc-likely-finish={likely.kind} style={{ display: 'grid', gap: '0.35rem', fontSize: '0.88rem', minWidth: 0 }}>
      <span>
        <ValueSentence text={likely.words.drawn} /> <ValueSentence text={likely.words.likely} />
      </span>
      {lead && (
        <div data-gc-likely-lead style={{ display: 'flex', gap: '0.4rem 0.75rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: '0.4rem' }}>
          <span style={{ display: 'grid', gap: '0.1rem', flex: '1 1 18rem', minWidth: 0 }}>
            <span style={{ fontWeight: 600 }}>
              <ValueSentence text={lead.words.head} />
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              <ValueSentence text={lead.words.why} />
            </span>
          </span>
          {caller && (
            <a
              href={telHref(caller.phone)}
              title={`Call ${caller.name}, ${caller.phone}`}
              onClick={() => onCall?.(caller.partner.id)}
              style={{ padding: '0.3rem 0.8rem', borderRadius: 6, background: '#2563eb', color: 'white', fontWeight: 600, fontSize: '0.85rem', textDecoration: 'none', whiteSpace: 'nowrap' }}
            >
              Call {caller.first}
            </a>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * A band of the strip (shape D): a heading, a few words beside it, and a Key link at the right that shows the band's
 * legend. The legend is a first-month aid, so it stays behind the link; the squares' hovers and the tiles' words say
 * the same things.
 */
export function GcBand({ title, words, keyOn = false, onKey, children }: { title: string; words?: string; keyOn?: boolean; /** Unset: the band has no key. */ onKey?: () => void; children: ReactNode }) {
  return (
    <section data-gc-band={title} aria-label={title} style={{ borderTop: '1px solid var(--border)', paddingTop: '0.6rem', display: 'grid', gap: '0.55rem', minWidth: 0 }}>
      <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b style={{ fontSize: '0.85rem' }}>{title}</b>
        {words && <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{words}</span>}
        {onKey && (
        <button
          type="button"
          aria-expanded={keyOn}
          onClick={onKey}
          style={{ marginLeft: 'auto', background: 'none', border: 'none', padding: 0, font: 'inherit', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-link)', cursor: 'pointer' }}
        >
          {keyOn ? 'Hide the key' : 'Key'}
        </button>
        )}
      </div>
      {children}
    </section>
  )
}

/**
 * Set a start date right here, when buying out has none: it starts the stage's clock. The real build saves it through
 * Get started's own press (`setGcProjectStartItem`), and a refusal is said in words with the day kept.
 */
function SetStart({ onSet, today, projectId }: { onSet: (date: string) => Promise<void>; today: string; projectId: string }) {
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const id = `gc-health-start-${projectId}`
  const save = async () => {
    if (!date) return
    setBusy(true)
    setProblem(null)
    try {
      await onSet(date)
    } catch (e) {
      setProblem(`The start date did not save: ${formatErrorMessage(e, 'try again.')}`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div style={{ display: 'grid', gap: '0.3rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.85rem' }}>
        <label htmlFor={id} style={{ fontWeight: 600 }}>
          Set a start date
        </label>
        <input id={id} type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} style={{ ...input, height: 32, boxSizing: 'border-box' }} />
        <Btn onClick={() => void save()} disabled={busy || date === ''}>
          {busy ? 'Saving…' : 'Save'}
        </Btn>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>It also checks off "A start date is set" on Get started.</span>
      </div>
      {problem && (
        <div role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.85rem' }}>
          {problem}
        </div>
      )}
    </div>
  )
}

/** The square colors: saturated on purpose for the deadlines, theme tints for the days. */
const SQUARE_CLOSE = '#f59e0b'
const SQUARE_DUE = '#ef4444'

function daySquareStyle(d: CalendarDay, openEnd: boolean, narrow: boolean, sz: CalendarSizes): CSSProperties {
  const base: CSSProperties = {
    width: narrow ? '100%' : d.weekend ? sz.weekend : sz.day,
    height: narrow ? 34 : sz.day,
    borderRadius: 6,
    border: '1.5px solid var(--border)',
    background: 'var(--surface)',
    position: 'relative',
    display: 'grid',
    placeItems: 'center',
    fontSize: '0.7rem',
    fontVariantNumeric: 'tabular-nums',
    color: 'var(--text-muted)',
    boxSizing: 'border-box',
    opacity: d.weekend ? 0.8 : 1,
  }
  if (!d.inStage) return { ...base, borderStyle: 'dashed', opacity: 0.35 }
  if (d.deadline === 'due') return { ...base, background: SQUARE_DUE, borderColor: SQUARE_DUE, color: '#fff', fontWeight: 800 }
  if (d.deadline === 'close') return { ...base, background: 'var(--bg-amber-tint)', borderColor: SQUARE_CLOSE, color: 'var(--text-amber-700)', fontWeight: 700 }
  if (d.today) return { ...base, border: '3px solid var(--text-blue-500)', color: 'var(--text-blue-500)', fontWeight: 700 }
  if (d.past) return { ...base, background: 'var(--bg-blue-tint)', color: 'var(--text-base)' }
  if (openEnd) return { ...base, borderStyle: 'dashed', borderColor: SQUARE_DUE }
  return base
}

function DaySquare({ d, openEnd, narrow, sz = ROOMY }: { d: CalendarDay; openEnd: boolean; narrow: boolean; sz?: CalendarSizes }) {
  const title = [weekdayDate(d.on), ...d.events].join('. ').replace(/\.\./g, '.')
  return (
    <div style={daySquareStyle(d, openEnd, narrow, sz)} title={title} aria-label={title} data-today={d.today ? 'yes' : undefined}>
      {Number(d.on.slice(8))}
      {(d.came.length > 0 || d.questions > 0 || d.promised.length > 0) && d.inStage && (
        <span aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: 2, display: 'flex', gap: 2, justifyContent: 'center' }}>
          {d.came.slice(0, 4).map((_, i) => (
            <span key={`c${i}`} style={{ width: 5, height: 5, borderRadius: '50%', background: TILE.good }} />
          ))}
          {Array.from({ length: Math.min(2, d.questions) }, (_, i) => (
            <span key={`q${i}`} style={{ width: 5, height: 5, borderRadius: 1, background: SQUARE_CLOSE }} />
          ))}
          {d.promised.slice(0, 2).map((_, i) => (
            <span key={`p${i}`} style={{ width: 5, height: 5, borderRadius: '50%', border: `1.5px solid ${TILE.good}`, boxSizing: 'border-box' }} />
          ))}
        </span>
      )}
      {d.tag && (
        <span aria-hidden style={{ position: 'absolute', top: -7, right: -7, minWidth: 15, height: 15, padding: '0 3px', borderRadius: 8, background: '#2563eb', color: '#fff', fontSize: '0.58rem', fontWeight: 800, display: 'grid', placeItems: 'center', boxSizing: 'border-box' }}>
          {d.tag}
        </span>
      )}
    </div>
  )
}

/** The calendar's sizes; a strip too narrow for them takes the compact ones before it scrolls. */
interface CalendarSizes {
  day: number
  weekend: number
  gap: number
  week: number
  quiet: number
}
const ROOMY: CalendarSizes = { day: 34, weekend: 18, gap: 4, week: 14, quiet: 104 }
const COMPACT: CalendarSizes = { day: 28, weekend: 15, gap: 3, week: 10, quiet: 86 }
const LANE_HEIGHT = 30
/** Lines a week's label lane may take: two as a rule, a third when labels crowd. */
const LANE_ROWS = 3
const LABEL_AIR = 8

/** How wide the day calendar draws at a size: busy weeks as days, quiet weeks as one rectangle. */
function calendarWidth(weeks: CalendarDay[][], sz: CalendarSizes): number {
  return weeks.reduce((w, week) => w + (weekIsQuiet(week) ? quietWeekWidth(sz) : 5 * sz.day + 2 * sz.weekend + 6 * sz.gap), 0) + sz.week * Math.max(0, weeks.length - 1)
}

/** A quiet week: its working-week rectangle, then Saturday and Sunday as the narrow squares a busy week has. */
function quietWeekWidth(sz: CalendarSizes): number {
  return sz.quiet + 2 * (sz.weekend + sz.gap)
}

/** Monday to Friday of a week: "Sep 14 – 18". The rectangle of a quiet week says these, its Sunday and Saturday stand either side (the owner, 2026-10-05; v2.5558). */
function workWeekRange(week: CalendarDay[]): string {
  return weekRange(week.filter((d) => !d.weekend))
}

/**
 * Saturday or Sunday beside a quiet week's rectangle: the busy week's narrow square with no number
 * (the rectangle gives the dates; the hover names the day). Ahead of today it is dashed grey, never
 * red: the red stays on the working days that are running out.
 */
function QuietWeekend({ d, sz, full }: { d: CalendarDay; sz: CalendarSizes; full: boolean }) {
  const ahead = d.inStage && !d.past && !d.today
  return (
    <div
      title={weekdayDate(d.on)}
      aria-label={weekdayDate(d.on)}
      data-weekend="yes"
      style={{
        ...daySquareStyle(d, false, full, sz),
        height: 34,
        ...(ahead ? { borderStyle: 'dashed', borderColor: 'var(--border-strong)', background: 'transparent' } : {}),
      }}
    />
  )
}

/** A week's two ends, Sunday to Saturday: "Sep 27 – Oct 3", or "Oct 4 – 10" inside one month. */
function weekRange(week: CalendarDay[]): string {
  const first = week[0]?.on ?? ''
  const last = week[week.length - 1]?.on ?? ''
  return first.slice(5, 7) === last.slice(5, 7) ? `${shortDate(first)} – ${Number(last.slice(8))}` : `${shortDate(first)} – ${shortDate(last)}`
}

/** The labels under a week's squares, each centered on its day, a second line when two would touch. */
function laneLabels(week: CalendarDay[], sz: CalendarSizes): { on: string; lines: string[]; left: number; width: number; row: number; color: string }[] {
  const out: { on: string; lines: string[]; left: number; width: number; row: number; color: string }[] = []
  const weekWidth = week.reduce((w, d) => w + (d.weekend ? sz.weekend : sz.day), 0) + sz.gap * (week.length - 1)
  let x = 0
  for (const d of week) {
    const size = d.weekend ? sz.weekend : sz.day
    const label = d.inStage ? d.label : undefined
    if (label) {
      const lines = label.split(' · ')
      // About 5.6px a character at the label's size, with a little air.
      const width = Math.round(Math.max(...lines.map((l) => l.length)) * 5.6 + 4)
      const left = Math.min(Math.max(x + size / 2 - width / 2, -sz.week / 2), weekWidth + sz.week / 2 - width)
      const rows = lines.length
      // The first row that is free across this label's width.
      let row = 0
      // Two labels need a little air between them on a line, else the later one drops a line.
      while (row < LANE_ROWS && out.some((o) => o.left < left + width + LABEL_AIR && left < o.left + o.width + LABEL_AIR && rangesTouch(o.row, o.lines.length, row, rows))) row++
      if (row + rows <= LANE_ROWS) {
        out.push({
          on: d.on,
          lines,
          left,
          width,
          row,
          color: d.today ? 'var(--text-blue-500)' : d.deadline === 'due' ? 'var(--text-red-700)' : d.deadline === 'close' ? 'var(--text-amber-700)' : 'var(--text-base)',
        })
      }
    }
    x += size + sz.gap
  }
  return out
}

function rangesTouch(rowA: number, linesA: number, rowB: number, linesB: number): boolean {
  return rowA < rowB + linesB && rowB < rowA + linesA
}

/**
 * The stage's calendar (the owner, 2026-10-04): a square a day with a little space where one week
 * becomes the next, weekends narrow; building is a square a week with a space between months. On a
 * phone the weeks stack as rows of a small calendar. Every square's hover lists its day.
 */
function Calendar({ calendar, width, stage, showKey }: { calendar: StageCalendar; width: number; stage: GcProject['stage']; showKey: boolean }) {
  const scroller = useRef<HTMLDivElement>(null)
  // A calendar wider than the strip opens with today in view.
  useEffect(() => {
    const el = scroller.current
    if (!el || el.scrollWidth <= el.clientWidth) return
    const today = el.querySelector<HTMLElement>('[data-today="yes"]')
    if (today) el.scrollLeft = Math.max(0, today.offsetLeft - el.clientWidth / 2)
  }, [calendar, width])
  const buyout = stage === 'buyout'
  const summary = calendar.summary.length > 0 && (
    <div style={{ display: 'flex', gap: '0.3rem 1.1rem', flexWrap: 'wrap', fontSize: '0.85rem' }}>
      {calendar.summary.map((x) => (
        <span key={x.label} style={{ color: x.tone === 'bad' ? 'var(--text-red-700)' : x.tone === 'warn' ? 'var(--text-amber-700)' : x.tone === 'good' ? 'var(--text-green-700)' : 'var(--text-base)' }}>
          {x.value && <b style={{ fontVariantNumeric: 'tabular-nums' }}>{x.value}</b>} {x.label}
        </span>
      ))}
    </div>
  )
  const legendDot = (style: CSSProperties, words: string) => (
    <span style={{ display: 'inline-flex', gap: '0.3rem', alignItems: 'center' }}>
      <span aria-hidden style={{ display: 'inline-block', boxSizing: 'border-box', ...style }} />
      {words}
    </span>
  )

  if (calendar.mode === 'weeks') {
    const months: { month: number; weeks: CalendarWeek[] }[] = []
    for (const w of calendar.squares) {
      const last = months[months.length - 1]
      if (last && last.month === w.month) last.weeks.push(w)
      else months.push({ month: w.month, weeks: [w] })
    }
    return (
      <div style={{ display: 'grid', gap: '0.45rem', minWidth: 0 }}>
        {summary}
        <div ref={scroller} style={{ overflowX: 'auto', paddingBottom: 4 }}>
          <div style={{ display: 'flex', gap: 10, width: 'max-content' }}>
            {months.map((m) => (
              <div key={`${m.month}-${m.weeks[0]?.start}`} style={{ display: 'grid', gap: 4 }}>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', textAlign: 'center', paddingBottom: 3, borderBottom: '1px solid var(--border-strong)' }}>{MONTHS[m.month]}</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  {m.weeks.map((w) => {
                    const title = [`Week of ${shortDate(w.start)}`, ...w.events, ...(w.current ? ['This week.'] : [])].join('. ').replace(/\.\./g, '.')
                    const style: CSSProperties = {
                      width: 22,
                      height: 22,
                      borderRadius: 5,
                      border: '1.5px solid var(--border)',
                      background: 'var(--surface)',
                      position: 'relative',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: '0.55rem',
                      color: 'var(--text-muted)',
                      boxSizing: 'border-box',
                      ...(w.past ? { background: 'var(--bg-blue-tint)', color: 'var(--text-base)' } : {}),
                      ...(w.current ? { border: '3px solid var(--text-blue-500)', color: 'var(--text-blue-500)', fontWeight: 700 } : {}),
                      ...(w.kind === 'next' ? { background: 'var(--bg-amber-tint)', borderColor: SQUARE_CLOSE } : {}),
                      ...(w.kind === 'late' ? { background: SQUARE_DUE, borderColor: SQUARE_DUE, color: '#fff' } : {}),
                      ...(w.kind === 'end' ? { border: `3px solid ${SQUARE_DUE}`, color: 'var(--text-red-700)', fontWeight: 800 } : {}),
                    }
                    return (
                      <div key={w.start} style={style} title={title} aria-label={title} data-today={w.current ? 'yes' : undefined}>
                        {Number(w.start.slice(8))}
                        {w.marks.length > 0 && (
                          <span aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: 1, display: 'flex', gap: 2, justifyContent: 'center' }}>
                            {w.marks.slice(0, 3).map((k, i) => (
                              <span key={i} style={{ width: 4, height: 4, borderRadius: '50%', background: k === 'good' ? TILE.good : 'var(--surface)', border: k === 'bad' ? `1px solid ${SQUARE_DUE}` : 'none' }} />
                            ))}
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
        {showKey && (
        <div style={{ display: 'flex', gap: '0.3rem 1rem', flexWrap: 'wrap', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          <span>A square a week, the months apart.</span>
          {legendDot({ width: 12, height: 12, borderRadius: 3, background: 'var(--bg-blue-tint)', border: '1.5px solid var(--border)' }, 'gone by')}
          {legendDot({ width: 12, height: 12, borderRadius: 3, border: '3px solid var(--text-blue-500)' }, 'this week')}
          {legendDot({ width: 12, height: 12, borderRadius: 3, background: 'var(--bg-amber-tint)', border: `1.5px solid ${SQUARE_CLOSE}` }, 'next milestone')}
          {legendDot({ width: 12, height: 12, borderRadius: 3, background: SQUARE_DUE }, 'a late milestone')}
          {legendDot({ width: 12, height: 12, borderRadius: 3, border: `3px solid ${SQUARE_DUE}` }, 'the finish')}
          {legendDot({ width: 6, height: 6, borderRadius: '50%', background: TILE.good }, 'milestone met')}
        </div>
        )}
      </div>
    )
  }

  const narrow = width < 560
  // The roomy sizes when they fit; the compact ones before the strip has to scroll.
  const sz = calendarWidth(calendar.weeks, ROOMY) <= width ? ROOMY : COMPACT
  const openEnd = calendar.openEnd
  const legend = (
    <div style={{ display: 'flex', gap: '0.3rem 1rem', flexWrap: 'wrap', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
      {legendDot({ width: 12, height: 12, borderRadius: 3, background: 'var(--bg-blue-tint)', border: '1.5px solid var(--border)' }, 'gone by')}
      {legendDot({ width: 12, height: 12, borderRadius: 3, border: '3px solid var(--text-blue-500)' }, 'today')}
      {!buyout && legendDot({ width: 12, height: 12, borderRadius: 3, background: 'var(--bg-amber-tint)', border: `1.5px solid ${SQUARE_CLOSE}` }, 'questions close · quotes wanted')}
      {legendDot({ width: 12, height: 12, borderRadius: 3, background: SQUARE_DUE }, buyout ? 'the start' : 'bid due')}
      {legendDot({ width: 6, height: 6, borderRadius: '50%', background: TILE.good }, buyout ? 'a paper came in' : 'a quote came in')}
      {!buyout && legendDot({ width: 6, height: 6, borderRadius: 1, background: SQUARE_CLOSE }, 'a question was asked')}
      {!buyout && legendDot({ width: 6, height: 6, borderRadius: '50%', border: `1.5px solid ${TILE.good}` }, 'a quote promised by')}
      {legendDot({ width: 22, height: 10, borderRadius: 3, border: '1.5px dashed var(--border-strong)' }, 'a week with nothing in it')}
    </div>
  )
  /** A quiet week: one rectangle with its dates, and what kind of quiet under it. */
  const lastWeek = calendar.weeks[calendar.weeks.length - 1]
  const quietWords = (week: CalendarDay[]) => {
    // Every week past today on a job with no last day is dashed red; the last one says why.
    const isOpen = Boolean(openEnd) && week.some((d) => d.inStage) && week.every((d) => !d.inStage || (!d.past && !d.today))
    const past = week.every((d) => d.past || !d.inStage)
    const n = weekWorkingDays(week)
    return {
      isOpen,
      past,
      words: isOpen && week === lastWeek ? (openEnd ?? '') : past ? 'nothing came in' : `${n} working ${n === 1 ? 'day' : 'days'}`,
    }
  }
  const quietBox = (week: CalendarDay[], full: boolean): CSSProperties => {
    const q = quietWords(week)
    return {
      height: 34,
      width: full ? '100%' : sz.quiet,
      borderRadius: 6,
      boxSizing: 'border-box',
      display: 'grid',
      placeItems: 'center',
      fontSize: '0.72rem',
      fontVariantNumeric: 'tabular-nums',
      border: `1.5px ${q.past ? 'solid' : 'dashed'} ${q.isOpen ? SQUARE_DUE : q.past ? 'var(--border)' : 'var(--border-strong)'}`,
      background: q.past ? 'var(--bg-blue-tint)' : 'transparent',
      color: q.isOpen ? 'var(--text-red-700)' : q.past ? 'var(--text-base)' : 'var(--text-muted)',
    }
  }

  if (narrow) {
    // A phone: the weeks stack as rows of a small calendar; a quiet week is one row.
    return (
      <div style={{ display: 'grid', gap: '0.45rem', minWidth: 0 }}>
        {summary}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 0.55fr) repeat(5, minmax(0, 1fr)) minmax(0, 0.55fr)', gap: 4 }}>
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((h) => (
            <span key={h} style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textAlign: 'center', fontWeight: 700 }}>{h}</span>
          ))}
          {calendar.weeks.map((week) =>
            weekIsQuiet(week) ? (
              <Fragment key={week[0]?.on}>
                {/* Sunday, then the working week as one rectangle, then Saturday (weeks run Sunday to Saturday, v2.5558). */}
                {week[0] && <QuietWeekend d={week[0]} sz={sz} full />}
                <div style={{ gridColumn: '2 / 7', ...quietBox(week, true) }} title={`${workWeekRange(week)}: ${quietWords(week).words}`}>
                  {workWeekRange(week)} · {quietWords(week).words}
                </div>
                {week[6] && <QuietWeekend d={week[6]} sz={sz} full />}
              </Fragment>
            ) : (
              week.map((d) => <DaySquare key={d.on} d={d} openEnd={Boolean(openEnd) && d.inStage && !d.past && !d.today} narrow />)
            ),
          )}
        </div>
        {/* A phone has no hover: the days that matter are listed under the calendar. */}
        <div style={{ display: 'grid', gap: '0.15rem', fontSize: '0.8rem' }}>
          {calendar.weeks.flat().filter((d) => d.inStage && d.label).map((d) => (
            <span key={d.on} style={{ color: d.today ? 'var(--text-blue-500)' : d.deadline === 'due' ? 'var(--text-red-700)' : d.deadline === 'close' ? 'var(--text-amber-700)' : 'var(--text-base)' }}>
              <b style={{ fontVariantNumeric: 'tabular-nums' }}>{weekdayDate(d.on)}</b> · {d.label?.replace(' · ', ', ')}
            </span>
          ))}
          {openEnd && <span style={{ color: 'var(--text-red-700)', fontWeight: 700 }}>{openEnd}</span>}
        </div>
        {showKey && legend}
      </div>
    )
  }
  return (
    <div style={{ display: 'grid', gap: '0.45rem', minWidth: 0 }}>
      {summary}
      <div ref={scroller} style={{ overflowX: 'auto', paddingBottom: 4, paddingTop: 8 }}>
        <div style={{ display: 'flex', gap: sz.week, width: 'max-content', alignItems: 'flex-start' }}>
          {calendar.weeks.map((week) => {
            // The week's dates sit centred over its squares, like the labels under them, on a hairline the width of the
            // week: where one hairline ends and the next begins is where one week becomes the next (the owner, 2026-10-15).
            // A quiet week keeps the hairline under its empty heading, so the rhythm holds.
            const head = (
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', height: 18, boxSizing: 'border-box', textAlign: 'center', paddingBottom: 3, borderBottom: '1px solid var(--border-strong)' }}>
                {weekIsQuiet(week) ? '' : weekRange(week)}
              </span>
            )
            if (weekIsQuiet(week)) {
              const q = quietWords(week)
              return (
                <div key={week[0]?.on} style={{ display: 'grid', gap: 3, width: quietWeekWidth(sz) }}>
                  {head}
                  <span style={{ height: 12 }} />
                  {/* The rectangle is Monday to Friday; the weekend stands either side of it as it does in a busy week (the owner, 2026-10-05; Sunday first since v2.5558). */}
                  <div style={{ display: 'flex', gap: sz.gap }}>
                    {week[0] && <QuietWeekend d={week[0]} sz={sz} full={false} />}
                    <div style={quietBox(week, false)} title={`${workWeekRange(week)}: ${q.words}`} aria-label={`${workWeekRange(week)}: ${q.words}`}>
                      {workWeekRange(week)}
                    </div>
                    {week[6] && <QuietWeekend d={week[6]} sz={sz} full={false} />}
                  </div>
                  <span style={{ height: LANE_HEIGHT, fontSize: '0.66rem', textAlign: 'center', fontWeight: q.isOpen ? 700 : 500, color: q.isOpen ? 'var(--text-red-700)' : 'var(--text-muted)' }}>{q.words}</span>
                </div>
              )
            }
            const labels = laneLabels(week, sz)
            return (
              <div key={week[0]?.on} style={{ display: 'grid', gap: 3 }}>
                {head}
                {/* The weekday over each square, so a number reads as a day. */}
                <div style={{ display: 'flex', gap: sz.gap }} aria-hidden>
                  {week.map((d, i) => (
                    <span key={d.on} style={{ width: d.weekend ? sz.weekend : sz.day, textAlign: 'center', fontSize: '0.62rem', fontWeight: 700, color: d.today ? 'var(--text-blue-500)' : 'var(--text-muted)' }}>
                      {'SMTWTFS'[i]}
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: sz.gap }}>
                  {week.map((d) => (
                    <DaySquare key={d.on} d={d} openEnd={Boolean(openEnd) && d.inStage && !d.past && !d.today} narrow={false} sz={sz} />
                  ))}
                </div>
                {/* Labels in their own lane: they never move a square, and two that would touch take two lines. */}
                <div style={{ position: 'relative', height: Math.max(LANE_HEIGHT, ...labels.map((l) => (l.row + l.lines.length) * 14 + 2)) }}>
                  {labels.map((l) => (
                    <span key={l.on} style={{ position: 'absolute', top: l.row * 14, left: l.left, width: l.width, textAlign: 'center', fontSize: '0.66rem', lineHeight: 1.15, fontWeight: 700, whiteSpace: 'nowrap', color: l.color }}>
                      {l.lines.map((line) => (
                        <span key={line} style={{ display: 'block' }}>
                          {line}
                        </span>
                      ))}
                    </span>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      {showKey && legend}
    </div>
  )
}
