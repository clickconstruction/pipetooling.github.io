/**
 * GC mode, the real build, the schedule's PR 7a: the schedule as a Gantt: the links, the chain that
 * sets the finish, held work, the plan at Start, weekends and holidays, zoom, groups and filters.
 * It draws; `schedule/gantt.ts` works everything out. Moved word for word from the GC mode
 * prototype (branch spike/gc-mode, `GcGantt.tsx`); the plan is
 * to-dos/gc-mode/mockups/schedule-pr7.md on that branch.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { addDays } from '../../lib/gc/building'
import { daysBetween, plannedPct, type MilestoneRow, type ScheduleItem } from '../../lib/gc/schedule/schedule'
import { shortDate, weekdayDate } from '../../lib/gc/words'
import { NO_FILTERS, TIGHT_SPARE_DAYS, ZOOM_PX, ganttAxis, ganttBars, ganttCompanies, ganttCounts, ganttFilter, ganttGroups, ganttLinks, ganttListGroups, ganttNeighbors, linkPath, rowsInView, lastFinishDay, spareTail, type GanttRowEntry, type GanttBar, type GanttFilters, type GanttGroup, type GanttGroupBy, type GanttHold, type GanttZoom } from '../../lib/gc/schedule/gantt'
import { waitKind, type WaitRow } from '../../lib/gc/schedule/waits'
import { lostDayTitle, lostDaysWords, type LostDay } from '../../lib/gc/schedule/daysLost'
import { actualWords } from '../../lib/gc/schedule/actualDates'
import { movedParts, partSpans, partStanding, type PartSpan } from '../../lib/gc/schedule/splitBars'
import { Chip } from './gcUi'
import { twoLines } from './gcBuildingCss'
import { GcGanttList } from './GcGanttList'
import { EmptyState, type EmptyStateWords } from '../EmptyState'
import { GcPeopleStrip } from './GcPeopleStrip'
import { GcCrowdedLane } from './GcPlaces'
import { TRADES_IN_ONE_PLACE, crowdedPlaces, type CrowdedWeek } from '../../lib/gc/schedule/places'
import type { PeopleWeek } from '../../lib/gc/schedule/peopleOnSite'
import { GcGanttPrint, type GanttPrintFiling } from './GcGanttPrint'
import { GcScheduleExport } from './GcScheduleExport'
import type { GanttPrintJob } from '../../lib/gc/schedule/ganttPrint'

const HEAD_H = 46
const MS_H = 40
const GROUP_H = 30
const ROW_H = 32
const BAR_H = 16
/** A split line's part (G-39): a lower row under its line's, with a thinner bar. */
const PART_H = 26
const PART_BAR_H = 12

/** Saturated on purpose: these are the chart's status colors, the same in both themes. */
const C = { blue: '#3b82f6', green: '#16a34a', red: '#dc2626', amber: '#d97706', violet: '#7c3aed' }
const MS_COLORS: Record<MilestoneRow['state'], string> = { hit: C.green, missed: C.red, late: C.red, due: 'var(--text-muted)' }

const FILTER_WORDS: { key: keyof GanttFilters; label: string; title: string }[] = [
  { key: 'critical', label: `${TIGHT_SPARE_DAYS} or fewer spare days`, title: 'The work that sets the finish: a slip of a week here moves the last day.' },
  { key: 'late', label: 'Late or behind', title: 'Past its finish, behind where the plan has it today, or an inspection that failed.' },
  { key: 'held', label: 'Held', title: "Waiting on a submittal, a question about the plans, a change order the customer has not signed, a delivery, a decision, a permit, the utility or the company's papers." },
  { key: 'soon', label: 'Next 3 weeks', title: 'Under way now or starting inside three weeks.' },
  { key: 'moved', label: 'Moved since Start', title: 'Not where the plan at Start had it.' },
]

function seg<T extends string>(value: T, options: { key: T; label: string }[], onChange: (v: T) => void, label: string) {
  return (
    <span role="group" aria-label={label} style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 999, overflow: 'hidden' }}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          style={{
            border: 'none',
            padding: '0.25rem 0.75rem',
            fontSize: '0.8rem',
            cursor: 'pointer',
            fontWeight: value === o.key ? 600 : 400,
            background: value === o.key ? 'var(--bg-blue-200)' : 'transparent',
            color: value === o.key ? 'var(--text-blue-800)' : 'var(--text-muted)',
          }}
        >
          {o.label}
        </button>
      ))}
    </span>
  )
}

const quietBtn: CSSProperties = { background: 'none', border: '1px solid var(--border)', borderRadius: 6, padding: '0.25rem 0.6rem', fontSize: '0.8rem', cursor: 'pointer', color: 'var(--text-base)' }

/** How a bar is drawn for where it stands. */
function barLook(b: GanttBar): CSSProperties {
  const insp = Boolean(b.item.activity.inspection)
  const edge = b.critical ? `2px solid ${C.red}` : b.tight ? `1.5px solid ${C.red}` : null
  if (b.status === 'done') return { background: 'var(--bg-green-200)', border: `1.5px solid ${C.green}` }
  if (b.status === 'failed') return { background: 'var(--bg-red-tint)', border: `2px solid ${C.red}` }
  if (b.hold) return { background: 'repeating-linear-gradient(135deg, var(--bg-amber-100) 0 5px, var(--surface) 5px 10px)', border: edge ?? `1.5px solid ${C.amber}` }
  if (insp) return { background: 'var(--bg-violet-100)', border: edge ?? `1.5px dashed ${C.violet}` }
  if (b.status === 'late') return { background: 'var(--bg-red-tint)', border: `2px solid ${C.red}` }
  if (b.status === 'behind') return { background: 'var(--bg-blue-200)', border: edge ?? `1.5px solid ${C.amber}` }
  return { background: b.item.actual > 0 ? 'var(--bg-blue-200)' : 'var(--bg-blue-tint)', border: edge ?? `1.5px solid ${C.blue}` }
}

/** The one thing worth saying beside a bar, if anything: what holds it, how it failed, its trade at work uncovered (G-138), what the daily log says against it (G-60), how far it moved. */
function barNote(b: GanttBar, log?: { note: string }, uninsured?: { note: string }): { words: string; color: string } | null {
  const a = b.item.activity
  if (b.status === 'done') return null
  const fails = a.inspection && !a.inspection.passedOn ? (a.inspection.failed ?? []) : []
  const lastFail = fails[fails.length - 1]
  if (lastFail) return { words: `failed ${shortDate(lastFail.on)}, seen again ${shortDate(lastFail.reinspectOn)}`, color: 'var(--text-red-700)' }
  if (b.hold) return { words: `waits on ${b.hold.words}${b.hold.late ? ', late' : ''}`, color: b.hold.late ? 'var(--text-red-700)' : 'var(--text-amber-800)' }
  if (uninsured) return { words: uninsured.note, color: 'var(--text-red-700)' }
  if (log) return { words: log.note, color: 'var(--text-amber-800)' }
  if (b.coTail) return { words: `+${b.coTail.days} ${b.coTail.days === 1 ? 'day' : 'days'} by change order, not on the dates yet`, color: 'var(--text-violet-800)' }
  if (b.item.slipDays > 0) return { words: `${b.item.slipDays} ${b.item.slipDays === 1 ? 'day' : 'days'} later than at Start`, color: 'var(--text-muted)' }
  if (b.item.slipDays < 0) return { words: `${-b.item.slipDays} ${b.item.slipDays === -1 ? 'day' : 'days'} sooner than at Start`, color: 'var(--text-muted)' }
  return null
}

/** The groups with nothing left to do, which open folded. */
function finishedGroups(items: ScheduleItem[], float: Map<string, number>, holds: Map<string, GanttHold>, today: string, building: boolean, by: GanttGroupBy, phases: readonly string[] = []): Set<string> {
  if (!building) return new Set()
  return new Set(
    ganttGroups(ganttBars(items, float, holds, today, building), by, phases)
      .filter((g) => g.bars.every((b) => b.status === 'done'))
      .map((g) => g.key),
  )
}

export function GcGantt({
  items,
  float,
  milestones,
  holds,
  today,
  building,
  picked,
  onPick,
  onMove,
  planOf,
  onLink,
  onUnlink,
  tails,
  waits,
  lost,
  lateSaid,
  logNotes,
  uninsured,
  peopleOf,
  crowded,
  callList,
  print,
  printFiling,
  earlier,
  real,
  toolbarExtra,
  onMovePart,
  company: companyFromTab,
  onCompany,
  phases = [],
}: {
  items: ScheduleItem[]
  float: Map<string, number>
  milestones: MilestoneRow[]
  /** What holds a line: a submittal not approved, a question not answered. */
  holds: Map<string, GanttHold>
  today: string
  /** Off while buying out: the schedule is being drawn, nothing is late yet. */
  building: boolean
  picked: string | null
  onPick: (lineId: string) => void
  /** Dropping a dragged bar (Phase 2): the tab asks why, then saves. Unset: bars do not drag. */
  onMove?: (lineId: string, start: string, finish: string) => void
  /** What a move would push and do to the finish, drawn while a bar is dragged. */
  planOf?: (lineId: string, start: string, finish: string) => { pushed: { lineId: string; start: string; finish: string }[]; words: string } | null
  /** A link drawn from one bar's end to another (G-34): `to` would wait on `from`. The tab asks why, then saves. */
  onLink?: (from: string, to: string) => void
  /** A link pressed: `to` would stop waiting on `from`. */
  onUnlink?: (from: string, to: string) => void
  /** Days a signed change order adds to a bar that are not on its dates yet (G-76), drawn as a tail after it. */
  tails?: Map<string, { days: number; words: string }>
  /** What the work waits on from outside the trades (G-73 to G-75): each a row over the groups, linked to the work it holds. */
  waits?: WaitRow[]
  /** Days the daily log says each bar lost to the weather (G-58), marked on the bar. */
  lost?: Map<string, LostDay[]>
  /** A trade's own new finish from its portal, not on the dates yet (G-117), drawn as an amber dashed tail. */
  lateSaid?: Map<string, { finish: string; words: string }>
  /** What this week's daily log says against a bar (G-60): a note beside it and a line on its hover card. */
  logNotes?: Map<string, { note: string; words: string }>
  /** A bar under way whose trade's insurance ran out (G-138): a red note beside it and a line on its hover card. No stripes: the work goes on. */
  uninsured?: Map<string, { note: string; words: string }>
  /** People on site per week (G-84), the plan's busiest day against the daily log's, for the weeks between two days. Given only by the office's tab; unset, no toggle and no strip. */
  peopleOf?: (from: string, to: string) => PeopleWeek[]
  /** Each place and week with too many trades in one place (G-83): a lane under the dates the job must meet. Given only by the office's tab; unset or empty, no lane. */
  crowded?: CrowdedWeek[]
  /** By company as a call list (G-115): drawn under the toolbar while the chart is grouped by company. */
  callList?: ReactNode
  /** The job's words for Print or PDF (G-21). Unset: the toolbar has no print button. */
  print?: GanttPrintJob
  /** Where Print or PDF files its copy (the schedule's PR 10): the job and its customer. */
  printFiling?: GanttPrintFiling
  /** Where each bar could start now that the work before it finished early (G-37): a green ghost behind it, and a line on its hover card. */
  earlier?: Map<string, { start: string; finish: string; words: string }>
  /** In a what-if copy (G-81): the real schedule's dates under each bar the copy moved, a grey ghost behind it and a line on its hover card. */
  real?: Map<string, { start: string; finish: string }>
  /** One more control at the end of the toolbar: the what-if's way in and out (G-81). */
  toolbarExtra?: ReactNode
  /** A split line's part dropped after a drag (G-39): the tab asks why, then saves. Unset: parts do not drag. */
  onMovePart?: (lineId: string, partId: string, start: string, finish: string) => void
  /** One company's work (G-13), held by the tab so the call list's Their work can pick it. With onCompany unset, the chart holds its own. */
  company?: string | undefined
  onCompany?: (company: string | undefined) => void
  /** The template's phases in order (#204): the chart opens By phase and the list groups by them. Empty: no phases. */
  phases?: readonly string[]
}) {
  const [zoom, setZoom] = useState<GanttZoom>('weeks')
  const [by, setBy] = useState<GanttGroupBy>(() => (phases.length > 0 ? 'phase' : 'trade'))
  // A phone gives the chart little room, so it opens as a list by stage, today first (G-19). Anyone can switch.
  const [view, setView] = useState<'chart' | 'list'>(() => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches ? 'list' : 'chart'))
  // The window the chart scroller shows (G-135): only the rows in it are drawn. Until the scroller is measured (a test has no layout), every row draws.
  const [win, setWin] = useState({ top: 0, height: Number.POSITIVE_INFINITY })
  const winFrame = useRef<number | null>(null)
  useEffect(() => {
    const el = scroller.current
    if (el && el.clientHeight > 0) setWin({ top: el.scrollTop, height: el.clientHeight })
  }, [])
  const [filters, setFilters] = useState<GanttFilters>(NO_FILTERS)
  // One company's work only (G-13): its name as By company groups it, or none for every company. The tab holds it when it passes onCompany.
  const [ownCompany, setOwnCompany] = useState<string | undefined>(undefined)
  const company = onCompany ? companyFromTab : ownCompany
  const setCompany = onCompany ?? setOwnCompany
  const [showLinks, setShowLinks] = useState(true)
  // Spare days as a faint tail after each bar (G-08), on request; held like the links, while the chart is open.
  const [showSpare, setShowSpare] = useState(false)
  // People on site per week (G-84): a strip under the rows, the whole job whatever is filtered or folded.
  const [showPeople, setShowPeople] = useState(false)
  // A group whose work is all done opens folded: it is history, and the live work gets the room.
  const [folded, setFolded] = useState<Set<string>>(() => finishedGroups(items, float, holds, today, building, 'trade'))
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  // A bar being dragged (Phase 2): the whole bar, or one end. `days` is how far, in days, from where it sat.
  const [drag, setDrag] = useState<{ id: string; mode: 'move' | 'start' | 'finish'; days: number } | null>(null)
  const dragFrom = useRef<{ id: string; mode: 'move' | 'start' | 'finish'; x0: number } | null>(null)
  // A drag ends in a click on the same bar: that click must not also open the editor.
  const justDragged = useRef(false)
  // A split line's parts (G-39) fold under it the way a group folds. A split line opens unfolded; the fold is the person's.
  const [partsFolded, setPartsFolded] = useState<Set<string>>(() => new Set())
  // A part being dragged (G-39): like a bar, but only the part moves, and its line's span follows.
  const [partDrag, setPartDrag] = useState<{ lineId: string; partId: string; mode: 'move' | 'start' | 'finish'; days: number } | null>(null)
  const partDragFrom = useRef<{ lineId: string; partId: string; mode: 'move' | 'start' | 'finish'; x0: number } | null>(null)
  const [partHover, setPartHover] = useState<{ lineId: string; partId: string; x: number; y: number } | null>(null)
  // A link being drawn (G-34): from a bar's end port to wherever the pointer is, over a bar or not.
  const [linking, setLinking] = useState<{ from: string; x: number; y: number; over: string | null } | null>(null)
  // Print or PDF (G-21): the window, fed the chart as the person has it.
  const [printing, setPrinting] = useState(false)
  // Export (G-136): its own window, fed what Print or PDF is fed; a file is always the whole schedule.
  const [exporting, setExporting] = useState(false)
  // A phone gives the names less room so a few weeks of bars still show beside them.
  const phone = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches
  const labelW = phone ? 168 : 360
  // On a phone the name column is 168px, too narrow for a name and its pill side by side: the cell stacks them,
  // the name on its own line and a smaller pill under it, so each has the whole column. A row is 32px and a
  // part's 26px, and both lines fit either; a split bar's caret spans the two (the phone pass, round five).
  const phoneStack = (caret: boolean, part?: boolean): CSSProperties => ({ display: 'grid', gridTemplateColumns: caret ? '0.8rem minmax(0, 1fr)' : 'minmax(0, 1fr)', alignContent: 'center', justifyItems: 'start', gap: part ? '0 0.4rem' : '2px 0.4rem' })
  const phoneName = (fontSize: string, lineHeight: number): CSSProperties => ({ fontSize, lineHeight, justifySelf: 'stretch' })

  const all = useMemo(() => ganttBars(items, float, holds, today, building, tails), [items, float, holds, today, building, tails])
  const companies = useMemo(() => ganttCompanies(all), [all])
  // A company picked whose bars are gone from the chart is no longer picked.
  const oneCompany = company !== undefined && companies.some((c) => c.company === company) ? company : undefined
  const counts = useMemo(() => ganttCounts(all, oneCompany), [all, oneCompany])
  const shown = useMemo(() => ganttFilter(all, filters, oneCompany), [all, filters, oneCompany])
  const groups = useMemo(() => ganttGroups(shown, by, phases), [shown, by, phases])
  const axis = useMemo(() => ganttAxis(all, milestones, today, zoom), [all, milestones, today, zoom])
  const people = useMemo(() => (showPeople && peopleOf ? peopleOf(axis.first, addDays(axis.first, axis.days - 1)) : []), [showPeople, peopleOf, axis.first, axis.days])
  const px = ZOOM_PX[zoom]
  const width = axis.days * px
  const x = (on: string) => daysBetween(axis.first, on) * px
  const todayX = x(today) + px / 2

  // The waits (deliveries, decisions, permits, the utility) sit under the milestones, over the groups.
  const waitList = useMemo(() => waits ?? [], [waits])
  const waitsH = waitList.length > 0 ? GROUP_H + waitList.length * ROW_H : 0
  // Too many in one place (G-83): a row for each place with a flagged week, between the dates the job must meet and the waits.
  const crowdH = crowded && crowded.length > 0 ? crowdedPlaces(crowded).length * ROW_H : 0
  // Where each row sits, so the links can be drawn over them. A folded group's bars have no row.
  const layout = useMemo(() => {
    const at = new Map<string, number>()
    const waitAt = new Map<string, number>()
    const entries: GanttRowEntry[] = []
    waitList.forEach((r, i) => waitAt.set(r.wait.id, HEAD_H + MS_H + crowdH + GROUP_H + i * ROW_H + ROW_H / 2))
    let y = HEAD_H + MS_H + crowdH + waitsH
    for (const g of groups) {
      entries.push({ kind: 'group', key: `g:${g.key}`, y, height: GROUP_H })
      y += GROUP_H
      if (folded.has(g.key)) continue
      for (const b of g.bars) {
        at.set(b.id, y + ROW_H / 2)
        entries.push({ kind: 'bar', key: b.id, y, height: ROW_H, groupKey: g.key })
        y += ROW_H
        // A split line's parts (G-39): a row each under it, while its fold is open.
        if (!partsFolded.has(b.id)) {
          for (const pt of partSpans(b.item.activity)) {
            entries.push({ kind: 'part', key: `${b.id}:${pt.part.id}`, y, height: PART_H, groupKey: g.key, lineId: b.id })
            y += PART_H
          }
        }
      }
    }
    return { at, waitAt, entries, height: y }
  }, [groups, folded, waitList, waitsH, crowdH, partsFolded])
  const drawn = useMemo(() => rowsInView(layout.entries, win.top, win.height), [layout, win])
  // The tour's round five: the first held bar drawn, and the first at work with its insurance run out, each as its note says (G-77, G-138).
  const tourBars = useMemo(() => {
    let held: string | undefined
    let bare: string | undefined
    for (const g of groups) {
      if (folded.has(g.key)) continue
      for (const b of g.bars) {
        if (!drawn.has(b.id)) continue
        const note = barNote(b, logNotes?.get(b.id), uninsured?.get(b.id))
        if (!note) continue
        if (!held && b.hold && note.words.startsWith('waits on')) held = b.id
        if (!bare && note.words === uninsured?.get(b.id)?.note) bare = b.id
      }
    }
    return { held, bare }
  }, [groups, folded, drawn, logNotes, uninsured])
  const links = useMemo(() => (showLinks ? ganttLinks(shown).filter((l) => layout.at.has(l.from) && layout.at.has(l.to)) : []), [showLinks, shown, layout])
  const byId = useMemo(() => new Map(all.map((b) => [b.id, b])), [all])
  /** Where a dragged bar would sit: its dates with the drag applied, an end never crossing the other. */
  const draggedSpan = (b: GanttBar, d: { mode: 'move' | 'start' | 'finish'; days: number }) => {
    const a = b.item.activity
    const len = daysBetween(a.start, a.finish)
    if (d.mode === 'move') return { start: addDays(a.start, d.days), finish: addDays(a.finish, d.days) }
    if (d.mode === 'start') return { start: addDays(a.start, Math.min(d.days, len)), finish: a.finish }
    return { start: a.start, finish: addDays(a.finish, Math.max(d.days, -len)) }
  }
  const dragBar = drag ? byId.get(drag.id) : undefined
  const dragSpan = drag && dragBar ? draggedSpan(dragBar, drag) : null
  const dragPlan = useMemo(() => (drag && dragSpan && planOf && drag.days !== 0 ? planOf(drag.id, dragSpan.start, dragSpan.finish) : null), [drag, dragSpan?.start, dragSpan?.finish, planOf]) // eslint-disable-line react-hooks/exhaustive-deps
  const pushedTo = useMemo(() => new Map((dragPlan?.pushed ?? []).map((p) => [p.lineId, p])), [dragPlan])
  /** Where a dragged part would sit (G-39): its dates with the drag applied, an end never crossing the other. */
  const spanDragged = (sp: { start: string; finish: string }, d: { mode: 'move' | 'start' | 'finish'; days: number }) => {
    const len = daysBetween(sp.start, sp.finish)
    if (d.mode === 'move') return { start: addDays(sp.start, d.days), finish: addDays(sp.finish, d.days) }
    if (d.mode === 'start') return { start: addDays(sp.start, Math.min(d.days, len)), finish: sp.finish }
    return { start: sp.start, finish: addDays(sp.finish, Math.max(d.days, -len)) }
  }
  // While a part is dragged, its line's new span, and what that would push: the line's ghost and the pushed bars' ghosts.
  const partDragBar = partDrag ? byId.get(partDrag.lineId) : undefined
  const partDragSpan = useMemo(() => {
    const was = partDrag && partDragBar ? partSpans(partDragBar.item.activity).find((x) => x.part.id === partDrag.partId) : undefined
    return partDrag && was ? spanDragged(was, partDrag) : null
  }, [partDrag, partDragBar])
  const partDragLine = useMemo(() => (partDrag && partDragBar && partDragSpan ? movedParts(partDragBar.item.activity, partDrag.partId, partDragSpan.start, partDragSpan.finish) : null), [partDrag, partDragBar, partDragSpan])
  const partLineMoved = Boolean(partDragLine && partDragBar && (partDragLine.start !== partDragBar.item.activity.start || partDragLine.finish !== partDragBar.item.activity.finish))
  const partPlan = useMemo(() => (partDrag && partDragLine && partLineMoved && planOf ? planOf(partDrag.lineId, partDragLine.start, partDragLine.finish) : null), [partDrag, partDragLine, partLineMoved, planOf])
  const partPushedTo = useMemo(
    () => new Map([...(partDrag && partDragLine && partLineMoved ? [[partDrag.lineId, { lineId: partDrag.lineId, start: partDragLine.start, finish: partDragLine.finish }] as const] : []), ...(partPlan?.pushed ?? []).map((p) => [p.lineId, p] as const)]),
    [partDrag, partDragLine, partLineMoved, partPlan],
  )

  // The arrow keys move between bars (G-20): up and down to the next bar, left and right a week along. Enter opens one, as any button.
  const onKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const el = scroller.current
    const focused = document.activeElement
    if (!el || !(focused instanceof HTMLElement) || !focused.hasAttribute('data-gantt-bar')) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      const bars = [...el.querySelectorAll<HTMLElement>('[data-gantt-bar]')]
      const i = bars.indexOf(focused)
      const next = e.key === 'Home' ? bars[0] : e.key === 'End' ? bars[bars.length - 1] : bars[i + (e.key === 'ArrowDown' ? 1 : -1)]
      if (next) {
        e.preventDefault()
        next.focus()
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      el.scrollLeft += (e.key === 'ArrowRight' ? 7 : -7) * px
    }
  }

  // Open on today, and come back to it when the zoom changes.
  const toToday = () => {
    const el = scroller.current
    if (el) el.scrollLeft = Math.max(0, todayX - (el.clientWidth - labelW) / 3)
  }
  useEffect(toToday, [zoom, labelW]) // eslint-disable-line react-hooks/exhaustive-deps

  const regroup = (next: GanttGroupBy) => {
    setBy(next)
    setFolded(finishedGroups(items, float, holds, today, building, next, phases))
  }
  const printInput = useMemo(
    () =>
      print
        ? {
            bars: all,
            filters,
            filterNames: Object.fromEntries(FILTER_WORDS.map((f) => [f.key, f.label])) as Record<keyof GanttFilters, string>,
            by,
            folded,
            links: showLinks,
            spare: showSpare,
            milestones,
            waits: waitList,
            lost: lost ?? new Map<string, LostDay[]>(),
            today,
            building,
            job: print,
            // The chart's own note, with what the daily log says of the bar (G-60), so paper and screen say the same.
            noteOf: (bar: GanttBar) => barNote(bar, logNotes?.get(bar.id), uninsured?.get(bar.id)),
            ...(lateSaid ? { lateSaid } : {}),
            ...(earlier ? { earlier } : {}),
            // People on site per week under the last page's rows while the strip is on (G-144): our team's copy draws it.
            ...(showPeople && peopleOf ? { peopleOf } : {}),
            // One company picked (G-13): our team's copy prints its work only and says so.
            ...(oneCompany !== undefined ? { company: oneCompany } : {}),
          }
        : null,
    [print, all, filters, oneCompany, by, folded, showLinks, showSpare, milestones, waitList, lost, today, building, lateSaid, logNotes, uninsured, earlier, showPeople, peopleOf],
  )
  const anyFilter = Object.values(filters).some(Boolean) || oneCompany !== undefined
  const showAll = () => {
    setFilters(NO_FILTERS)
    setCompany(undefined)
  }
  // Nothing drawn (punch list #184): the filters hid every line, so their own Show all is the press.
  const nothingShown: EmptyStateWords = anyFilter ? { main: 'Nothing on the schedule passes these filters.', next: { label: 'Show all', onPress: showAll } } : { main: 'Nothing is on the schedule yet.' }
  // Open all whenever anything is folded (finished trades open folded); Fold all only when nothing is.
  const anyFolded = groups.some((g) => folded.has(g.key))
  const hovered = hover ? byId.get(hover.id) : undefined
  // Above the bars' ports (3), the links and the today line (2), so nothing on a bar paints over a name; under the header (5).
  const label: CSSProperties = { position: 'sticky', left: 0, zIndex: 4, width: labelW, minWidth: labelW, boxSizing: 'border-box', borderRight: '1px solid var(--border)', padding: '0 0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }

  const groupRow = (g: GanttGroup) => {
    const isFolded = folded.has(g.key)
    const left = x(g.start)
    const w = (daysBetween(g.start, g.finish) + 1) * px
    return (
      <div key={`g:${g.key}`} style={{ display: 'flex', height: GROUP_H, borderTop: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
        <div style={{ ...label, background: 'var(--bg-subtle)' }}>
          <button
            type="button"
            aria-expanded={!isFolded}
            onClick={() =>
              setFolded((was) => {
                const next = new Set(was)
                if (next.has(g.key)) next.delete(g.key)
                else next.add(g.key)
                return next
              })
            }
            title={isFolded ? 'Show its activities' : 'Fold into one bar'}
            style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'baseline', gap: '0.35rem', minWidth: 0, flex: 1, textAlign: 'left', color: 'var(--text-base)' }}
          >
            <span aria-hidden style={{ width: '0.8rem', color: 'var(--text-muted)' }}>{isFolded ? '▸' : '▾'}</span>
            <strong style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', ...(phone ? twoLines('0.8rem') : {}) }}>{g.title}</strong>
            {!phone && g.sub && <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.sub}</span>}
          </button>
          {building && <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-600)' }}>{Math.round(g.pct)}%</span>}
          {/* One chip, the worst news: behind before held. The rest is on the rows. */}
          {!phone && g.late > 0 ? <Chip tone="amber">{g.late} behind</Chip> : !phone && g.held > 0 ? <Chip tone="amber">{g.held} held</Chip> : null}
        </div>
        <div style={{ position: 'relative', width }}>
          {/* The group as one bar: its first start to its last finish, filled to what is done. */}
          <span
            title={`${g.title}: ${shortDate(g.start)} to ${shortDate(g.finish)}${building ? `, ${Math.round(g.pct)}% done` : ''}`}
            style={{ position: 'absolute', left, width: w, top: (GROUP_H - (isFolded ? 12 : 7)) / 2, height: isFolded ? 12 : 7, borderRadius: 3, background: 'var(--border-strong)', overflow: 'hidden' }}
          >
            <span style={{ display: 'block', height: '100%', width: `${Math.min(100, g.pct)}%`, background: g.pct >= 100 ? C.green : 'var(--text-600)' }} />
          </span>
        </div>
      </div>
    )
  }

  /** The spare-day tail (G-08): from the bar's end to its last day, at its foot, under the other tails. */
  const spareTailOf = (b: GanttBar) => {
    const t = spareTail(b)
    if (!t) return null
    return (
      <span
        aria-hidden
        data-gantt-spare={b.id}
        data-gantt-spare-to={t.to}
        style={{ position: 'absolute', left: x(t.from), width: t.days * px, top: (ROW_H + BAR_H) / 2, height: 3, boxSizing: 'border-box', background: 'var(--bg-blue-200)', borderRight: `1.5px solid ${C.blue}`, opacity: 0.8, pointerEvents: 'none' }}
      />
    )
  }

  const barRow = (b: GanttBar) => {
    const a = b.item.activity
    const dragging = drag?.id === b.id && dragSpan ? dragSpan : null
    const span = dragging ?? { start: a.start, finish: a.finish }
    const left = x(span.start)
    const w = Math.max(px, (daysBetween(span.start, span.finish) + 1) * px)
    const note = dragging ? null : barNote(b, logNotes?.get(b.id), uninsured?.get(b.id))
    // The days a change order adds, drawn after the bar until they are on its dates (G-76).
    const tailW = b.coTail && !dragging ? b.coTail.days * px : 0
    // A trade's own new finish, not on the dates yet (G-117): an amber dashed tail out to it.
    const saidTo = dragging ? undefined : lateSaid?.get(b.id)
    const saidW = saidTo && saidTo.finish > span.finish ? daysBetween(span.finish, saidTo.finish) * px : 0
    const canDrag = Boolean(onMove) && b.status !== 'done'
    const ghost = pushedTo.get(b.id) ?? partPushedTo.get(b.id)
    // The sooner days a pull would give it (G-37), drawn behind the bar so only the days it gains show.
    const soon = dragging ? undefined : earlier?.get(b.id)
    // In a what-if (G-81), where the real schedule has this bar: a dashed outline over it, so the difference shows on one
    // picture even where the copy only made the bar longer.
    const realSpan = dragging ? undefined : real?.get(b.id)
    const isPicked = picked === b.id
    const rowBg = isPicked ? 'var(--bg-blue-tint)' : 'var(--surface)'
    const said = `${b.item.label}, ${b.item.company}. ${weekdayDate(a.start)} to ${weekdayDate(a.finish)}. ${b.statusWords}.`
    // A split line (G-39): a caret before its name folds its parts, the way a group folds.
    const split = (a.parts ?? []).length > 0
    const partsShut = partsFolded.has(b.id)
    return (
      <div
        key={b.id}
        data-tour={b.id === tourBars.held ? 'gc-held-bar' : b.id === tourBars.bare ? 'gc-uninsured-bar' : undefined}
        style={{ display: 'flex', height: ROW_H, borderTop: '1px solid var(--border)', background: isPicked ? 'var(--bg-blue-tint)' : undefined }}
      >
        <div style={{ ...label, background: rowBg, paddingLeft: split ? '0.35rem' : '1.55rem', ...(phone ? phoneStack(split) : {}) }}>
          {split && (
            <button
              type="button"
              aria-expanded={!partsShut}
              aria-label={partsShut ? `Show the parts of ${b.item.label}` : `Fold the parts of ${b.item.label}`}
              title={partsShut ? 'Show its parts' : 'Fold its parts into the line'}
              onClick={() =>
                setPartsFolded((was) => {
                  const next = new Set(was)
                  if (next.has(b.id)) next.delete(b.id)
                  else next.add(b.id)
                  return next
                })
              }
              style={{ background: 'none', border: 'none', padding: 0, width: '0.8rem', flex: 'none', font: 'inherit', cursor: 'pointer', color: 'var(--text-muted)', ...(phone ? { gridRow: '1 / span 2' } : {}) }}
            >
              {partsShut ? '▸' : '▾'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onPick(b.id)}
            title="Change its dates and what it waits on"
            style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'var(--text-link)', cursor: 'pointer', textAlign: 'left', flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', ...(phone ? phoneName('0.78rem', 1.2) : {}) }}
          >
            {b.item.label}
          </button>
          {!phone && (
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {building && !a.inspection && !a.added
                ? b.status === 'done' || a.start > today
                  ? `${Math.round(b.item.actual)}%`
                  : `${Math.round(b.item.actual)}% · plan ${Math.round(b.item.plannedToday)}%`
                : `${shortDate(a.start)} – ${shortDate(a.finish)}`}
            </span>
          )}
          <Chip tone={b.tone} small={phone}>{b.statusWords}</Chip>
        </div>
        <div style={{ position: 'relative', width }}>
          {/* The days it really ran (G-55): a thin green line over the bar, open-ended until it finished. */}
          {a.actualStart && !dragging && (
            <span
              title={actualWords(a) ?? ''}
              style={{ position: 'absolute', left: x(a.actualStart), width: Math.max(px, (daysBetween(a.actualStart, a.actualFinish ?? (today > a.actualStart ? today : a.actualStart)) + 1) * px), top: 3, height: 3, borderRadius: 2, background: C.green, opacity: a.actualFinish ? 1 : 0.6 }}
            />
          )}
          {realSpan && (
            <span
              aria-hidden
              title={`Real: ${shortDate(realSpan.start)} to ${shortDate(realSpan.finish)}`}
              style={{ position: 'absolute', left: x(realSpan.start) - 2, width: Math.max(px, (daysBetween(realSpan.start, realSpan.finish) + 1) * px) + 4, top: (ROW_H - BAR_H) / 2 - 3, height: BAR_H + 6, borderRadius: 6, boxSizing: 'border-box', border: '1.5px dashed var(--text-muted)', background: 'transparent', zIndex: 2, pointerEvents: 'none' }}
            />
          )}
          {soon && (
            <span
              aria-hidden
              title={`Could start ${soon.words}`}
              style={{ position: 'absolute', left: x(soon.start), width: Math.max(px, (daysBetween(soon.start, soon.finish) + 1) * px), top: (ROW_H - BAR_H) / 2, height: BAR_H, borderRadius: 4, boxSizing: 'border-box', border: `1.5px dashed ${C.green}`, background: 'var(--bg-green-100)', opacity: 0.8 }}
            />
          )}
          {b.moved && b.status !== 'done' && (
            <span
              title={`In the plan at Start: ${shortDate(b.item.baseline.start)} to ${shortDate(b.item.baseline.finish)}`}
              style={{ position: 'absolute', left: x(b.item.baseline.start), width: (daysBetween(b.item.baseline.start, b.item.baseline.finish) + 1) * px, bottom: 3, height: 3, borderRadius: 2, background: 'var(--border-strong)' }}
            />
          )}
          <button
            type="button"
            aria-label={said}
            onClick={() => {
              if (justDragged.current) {
                justDragged.current = false
                return
              }
              onPick(b.id)
            }}
            onPointerDown={(e) => {
              if (!canDrag || e.button !== 0) return
              const r = e.currentTarget.getBoundingClientRect()
              const at = e.clientX - r.left
              // An end changes the length; the middle moves the whole bar. A short bar only moves.
              const mode = r.width >= 22 && at <= 6 ? 'start' : r.width >= 22 && at >= r.width - 6 ? 'finish' : 'move'
              dragFrom.current = { id: b.id, mode, x0: e.clientX }
              // Capture keeps the drag alive when the pointer leaves the bar. A browser that refuses still drags inside it.
              try {
                e.currentTarget.setPointerCapture(e.pointerId)
              } catch {
                // no capture
              }
            }}
            onPointerMove={(e) => {
              const from = dragFrom.current
              if (!from || from.id !== b.id) return
              const days = Math.round((e.clientX - from.x0) / px)
              if (days !== 0 || drag) {
                setHover(null)
                setDrag({ id: b.id, mode: from.mode, days })
              }
            }}
            onPointerUp={(e) => {
              const from = dragFrom.current
              dragFrom.current = null
              try {
                e.currentTarget.releasePointerCapture(e.pointerId)
              } catch {
                // was not captured
              }
              if (!from || !drag || drag.id !== b.id) return
              const to = draggedSpan(b, drag)
              setDrag(null)
              justDragged.current = true
              if (to.start !== a.start || to.finish !== a.finish) onMove?.(b.id, to.start, to.finish)
            }}
            onPointerCancel={() => {
              dragFrom.current = null
              setDrag(null)
            }}
            onMouseEnter={(e) => !drag && setHover({ id: b.id, x: e.clientX, y: e.clientY })}
            onMouseMove={(e) => !drag && setHover({ id: b.id, x: e.clientX, y: e.clientY })}
            onMouseLeave={() => setHover(null)}
            onFocus={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              setHover({ id: b.id, x: r.left, y: r.bottom })
            }}
            onBlur={() => setHover(null)}
            data-gantt-bar={b.id}
            style={{ position: 'absolute', left, width: w, top: (ROW_H - BAR_H) / 2, height: BAR_H, borderRadius: 4, boxSizing: 'border-box', overflow: 'hidden', padding: 0, cursor: canDrag ? (dragging ? 'grabbing' : 'grab') : 'pointer', touchAction: canDrag ? 'none' : undefined, ...barLook(b), ...(dragging ? { boxShadow: '0 4px 12px rgba(0,0,0,0.25)', zIndex: 4 } : {}) }}
          >
            {b.item.actual > 0 && b.status !== 'done' && (
              <span style={{ display: 'block', height: '100%', width: `${Math.min(100, b.item.actual)}%`, background: C.blue, opacity: 0.8 }} />
            )}
            {/* A day lost to the weather by the daily log (G-58): a dark stripe on that day. */}
            {!dragging &&
              (lost?.get(b.id) ?? []).map((d) => (
                <span key={d.date} aria-hidden title={lostDayTitle(d)} style={{ position: 'absolute', left: x(d.date) - left, top: 0, bottom: 0, width: Math.max(2, px), boxSizing: 'border-box', background: 'repeating-linear-gradient(90deg, var(--text-base) 0 2px, transparent 2px 4px)', opacity: 0.55, pointerEvents: 'none' }} />
              ))}
            {/* The ends take a pull to change the length. */}
            {canDrag && w >= 22 && <span aria-hidden style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, cursor: 'ew-resize' }} />}
            {canDrag && w >= 22 && <span aria-hidden style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 6, cursor: 'ew-resize' }} />}
          </button>
          {/* Its spare days (G-08): a faint tail at the bar's foot, out to the last day it can finish. Not while it is dragged. */}
          {showSpare && !dragging && spareTailOf(b)}
          {b.coTail && !dragging && (
            <span
              aria-hidden
              title={b.coTail.words}
              style={{ position: 'absolute', left: left + w, width: tailW, top: (ROW_H - BAR_H) / 2, height: BAR_H, borderRadius: '0 4px 4px 0', boxSizing: 'border-box', border: `1.5px dashed ${C.violet}`, borderLeft: 'none', background: 'repeating-linear-gradient(135deg, var(--bg-violet-100) 0 4px, var(--surface) 4px 8px)', pointerEvents: 'none' }}
            />
          )}
          {saidTo && saidW > 0 && (
            <span
              aria-hidden
              data-gantt-said={b.id}
              title={saidTo.words}
              style={{ position: 'absolute', left: left + w, width: saidW, top: (ROW_H - BAR_H) / 2, height: BAR_H, borderRadius: '0 4px 4px 0', boxSizing: 'border-box', border: `1.5px dashed ${C.amber}`, borderLeft: 'none', pointerEvents: 'none' }}
            />
          )}
          {/* The port (G-34): pull a line from here to another bar, and that bar waits on this one. */}
          {onLink && (
            <span
              role="button"
              aria-label={`Draw a wait from ${b.item.label}`}
              title="Pull a line to another bar: it will wait on this one."
              data-gantt-port={b.id}
              onPointerDown={(e) => {
                e.stopPropagation()
                e.preventDefault()
                const host = scroller.current?.getBoundingClientRect()
                setLinking({ from: b.id, x: e.clientX - (host?.left ?? 0) + (scroller.current?.scrollLeft ?? 0), y: e.clientY - (host?.top ?? 0) + (scroller.current?.scrollTop ?? 0), over: null })
              }}
              style={{ position: 'absolute', left: left + w + 1, top: ROW_H / 2 - 5, width: 10, height: 10, borderRadius: '50%', border: `1.5px solid ${C.blue}`, background: 'var(--surface)', cursor: 'crosshair', zIndex: 3, opacity: linking ? 1 : 0.55 }}
            />
          )}
          {/* The day it cannot start before, and the day it must finish by (G-36). */}
          {a.notBefore && (
            <span aria-hidden title={`Cannot start before ${weekdayDate(a.notBefore)}`} style={{ position: 'absolute', left: x(a.notBefore) - 1, top: 4, height: ROW_H - 8, width: 0, borderLeft: `2px solid ${C.violet}`, borderTop: `2px solid ${C.violet}`, borderBottom: `2px solid ${C.violet}`, boxSizing: 'border-box', paddingLeft: 4 }} />
          )}
          {a.mustFinishBy && (
            <span aria-hidden title={`Must finish by ${weekdayDate(a.mustFinishBy)}`} style={{ position: 'absolute', left: x(a.mustFinishBy) + px - 1, top: 4, height: ROW_H - 8, width: 0, borderRight: `2px solid ${a.finish > a.mustFinishBy ? C.red : C.violet}`, borderTop: `2px solid ${a.finish > a.mustFinishBy ? C.red : C.violet}`, borderBottom: `2px solid ${a.finish > a.mustFinishBy ? C.red : C.violet}`, boxSizing: 'border-box', paddingRight: 4 }} />
          )}
          {/* Where it sat, while it is dragged; and where a bar it pushes would land. */}
          {dragging && (
            <span aria-hidden style={{ position: 'absolute', left: x(a.start), width: Math.max(px, (daysBetween(a.start, a.finish) + 1) * px), top: (ROW_H - BAR_H) / 2, height: BAR_H, borderRadius: 4, boxSizing: 'border-box', border: '1.5px dashed var(--border-strong)' }} />
          )}
          {ghost && (
            <span aria-hidden style={{ position: 'absolute', left: x(ghost.start), width: Math.max(px, (daysBetween(ghost.start, ghost.finish) + 1) * px), top: (ROW_H - BAR_H) / 2, height: BAR_H, borderRadius: 4, boxSizing: 'border-box', border: `1.5px dashed ${C.amber}`, background: 'var(--bg-amber-100)', opacity: 0.75, zIndex: 3 }} />
          )}
          {dragging && (
            <span role="status" style={{ position: 'absolute', left: Math.max(0, Math.min(left, width - 350)), bottom: ROW_H - 4, zIndex: 6, width: 'max-content', maxWidth: 340, lineHeight: 1.3, background: 'var(--text-base)', color: 'var(--surface)', borderRadius: 6, padding: '4px 8px', fontSize: '0.72rem', fontWeight: 600, pointerEvents: 'none' }}>
              {weekdayDate(span.start)} to {weekdayDate(span.finish)} · {daysBetween(span.start, span.finish) + 1} days{dragPlan ? ` · ${dragPlan.words}` : ''}
            </span>
          )}
          {note && (
            <span style={{ position: 'absolute', left: left + w + Math.max(tailW, saidW) + 7, top: (ROW_H - 14) / 2, fontSize: '0.68rem', lineHeight: '14px', whiteSpace: 'nowrap', color: note.color, background: rowBg, padding: '0 3px', borderRadius: 3 }}>
              {note.words}
            </span>
          )}
        </div>
      </div>
    )
  }

  /** A split line's part (G-39): a row under its line, its bar at its own dates and filled to its percent, dragged like a bar. No links start or end at it. */
  const partRow = (b: GanttBar, pt: PartSpan) => {
    const key = `${b.id}:${pt.part.id}`
    const dragging = partDrag && partDrag.lineId === b.id && partDrag.partId === pt.part.id && partDragSpan ? partDragSpan : null
    const span = dragging ?? { start: pt.start, finish: pt.finish }
    const left = x(span.start)
    const w = Math.max(px, (daysBetween(span.start, span.finish) + 1) * px)
    const canDrag = Boolean(onMovePart) && pt.part.pct < 100
    const standing = partStanding(pt, pt.part.pct, today)
    const plan = Math.round(plannedPct(pt.start, pt.finish, today))
    const isPicked = picked === b.id
    const rowBg = isPicked ? 'var(--bg-blue-tint)' : 'var(--surface)'
    const words = !building ? `${shortDate(pt.start)} – ${shortDate(pt.finish)}` : pt.part.pct >= 100 ? '100%' : pt.start > today ? (pt.part.pct > 0 ? `${pt.part.pct}%` : 'not started') : `${pt.part.pct}% · plan ${plan}%`
    const edge = standing.tone === 'green' ? C.green : standing.tone === 'red' ? C.red : standing.tone === 'amber' ? C.amber : C.blue
    return (
      <div key={key} data-gantt-part-row={key} style={{ display: 'flex', height: PART_H, borderTop: '1px dashed var(--border)', background: isPicked ? 'var(--bg-blue-tint)' : undefined }}>
        <div style={{ ...label, background: rowBg, paddingLeft: '2.6rem', fontSize: '0.76rem', ...(phone && building ? phoneStack(false, true) : {}) }}>
          <button
            type="button"
            onClick={() => onPick(b.id)}
            title={`A part of ${b.item.label}. Press to open the line.`}
            style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'var(--text-base)', cursor: 'pointer', textAlign: 'left', flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', ...(phone && building ? phoneName('0.7rem', 1.1) : {}) }}
          >
            {pt.part.name}
          </button>
          {!phone && <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{words}</span>}
          {building && <Chip tone={standing.tone} small={phone}>{standing.words}</Chip>}
        </div>
        <div style={{ position: 'relative', width }}>
          {dragging && (
            <span aria-hidden style={{ position: 'absolute', left: x(pt.start), width: Math.max(px, (daysBetween(pt.start, pt.finish) + 1) * px), top: (PART_H - PART_BAR_H) / 2, height: PART_BAR_H, borderRadius: 3, boxSizing: 'border-box', border: '1.5px dashed var(--border-strong)' }} />
          )}
          <button
            type="button"
            aria-label={`${pt.part.name}, a part of ${b.item.label}. ${weekdayDate(pt.start)} to ${weekdayDate(pt.finish)}. ${pt.part.pct}% done, ${standing.words}.`}
            data-gantt-part={key}
            onClick={() => {
              if (justDragged.current) {
                justDragged.current = false
                return
              }
              onPick(b.id)
            }}
            onPointerDown={(e) => {
              if (!canDrag || e.button !== 0) return
              const r = e.currentTarget.getBoundingClientRect()
              const at = e.clientX - r.left
              const mode = r.width >= 22 && at <= 6 ? 'start' : r.width >= 22 && at >= r.width - 6 ? 'finish' : 'move'
              partDragFrom.current = { lineId: b.id, partId: pt.part.id, mode, x0: e.clientX }
              try {
                e.currentTarget.setPointerCapture(e.pointerId)
              } catch {
                // no capture
              }
            }}
            onPointerMove={(e) => {
              const from = partDragFrom.current
              if (!from || from.lineId !== b.id || from.partId !== pt.part.id) return
              const days = Math.round((e.clientX - from.x0) / px)
              if (days !== 0 || partDrag) {
                setPartHover(null)
                setPartDrag({ lineId: b.id, partId: pt.part.id, mode: from.mode, days })
              }
            }}
            onPointerUp={(e) => {
              const from = partDragFrom.current
              partDragFrom.current = null
              try {
                e.currentTarget.releasePointerCapture(e.pointerId)
              } catch {
                // was not captured
              }
              if (!from || !partDrag || partDrag.lineId !== b.id || partDrag.partId !== pt.part.id) return
              const to = spanDragged(pt, partDrag)
              setPartDrag(null)
              justDragged.current = true
              if (to.start !== pt.start || to.finish !== pt.finish) onMovePart?.(b.id, pt.part.id, to.start, to.finish)
            }}
            onPointerCancel={() => {
              partDragFrom.current = null
              setPartDrag(null)
            }}
            onMouseEnter={(e) => !partDrag && setPartHover({ lineId: b.id, partId: pt.part.id, x: e.clientX, y: e.clientY })}
            onMouseMove={(e) => !partDrag && setPartHover({ lineId: b.id, partId: pt.part.id, x: e.clientX, y: e.clientY })}
            onMouseLeave={() => setPartHover(null)}
            onFocus={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              setPartHover({ lineId: b.id, partId: pt.part.id, x: r.left, y: r.bottom })
            }}
            onBlur={() => setPartHover(null)}
            style={{
              position: 'absolute',
              left,
              width: w,
              top: (PART_H - PART_BAR_H) / 2,
              height: PART_BAR_H,
              borderRadius: 3,
              boxSizing: 'border-box',
              overflow: 'hidden',
              padding: 0,
              cursor: canDrag ? (dragging ? 'grabbing' : 'grab') : 'pointer',
              touchAction: canDrag ? 'none' : undefined,
              background: pt.part.pct >= 100 ? 'var(--bg-green-200)' : 'var(--bg-blue-tint)',
              border: `1.5px solid ${edge}`,
              ...(dragging ? { boxShadow: '0 4px 12px rgba(0,0,0,0.25)', zIndex: 4 } : {}),
            }}
          >
            {pt.part.pct > 0 && pt.part.pct < 100 && <span style={{ display: 'block', height: '100%', width: `${pt.part.pct}%`, background: C.blue, opacity: 0.8 }} />}
            {canDrag && w >= 22 && <span aria-hidden style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, cursor: 'ew-resize' }} />}
            {canDrag && w >= 22 && <span aria-hidden style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 6, cursor: 'ew-resize' }} />}
          </button>
          {dragging && (
            <span role="status" style={{ position: 'absolute', left: Math.max(0, Math.min(left, width - 350)), bottom: PART_H - 2, zIndex: 6, width: 'max-content', maxWidth: 340, lineHeight: 1.3, background: 'var(--text-base)', color: 'var(--surface)', borderRadius: 6, padding: '4px 8px', fontSize: '0.72rem', fontWeight: 600, pointerEvents: 'none' }}>
              {pt.part.name}: {weekdayDate(span.start)} to {weekdayDate(span.finish)} · {daysBetween(span.start, span.finish) + 1} days
              {partDragLine && partLineMoved ? ` · ${b.item.label} now runs ${shortDate(partDragLine.start)} to ${shortDate(partDragLine.finish)}` : ` · ${b.item.label} keeps its dates`}
              {partPlan ? ` · ${partPlan.words}` : ''}
            </span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div>
      <div data-tour="gc-gantt-toolbar" style={{ padding: '0.6rem 0.75rem', display: 'grid', gap: '0.5rem', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {seg(view, [{ key: 'chart', label: 'Chart' }, { key: 'list', label: 'List' }], setView, 'Chart or list')}
          {view === 'chart' && seg(zoom, [{ key: 'days', label: 'Days' }, { key: 'weeks', label: 'Weeks' }, { key: 'months', label: 'Months' }], setZoom, 'How close to look')}
          {/* The tour's anchors on the toolbar (round five) are spans that hold their buttons as one flex item, so nothing moves. */}
          <span data-tour="gc-gantt-group" style={{ display: 'inline-flex' }}>
            {seg(by, [...(phases.length > 0 ? [{ key: 'phase' as const, label: 'By phase' }] : []), { key: 'trade' as const, label: 'By trade' }, { key: 'stage' as const, label: 'By stage' }, { key: 'company' as const, label: 'By company' }], regroup, 'Group the chart')}
          </span>
          <span style={{ flex: 1 }} />
          <button type="button" style={quietBtn} onClick={toToday}>
            Today
          </button>
          <button type="button" style={quietBtn} aria-pressed={showLinks} onClick={() => setShowLinks((v) => !v)} title="The lines from each activity to the ones that wait on it">
            {showLinks ? 'Hide the links' : 'Show the links'}
          </button>
          <span data-tour="gc-gantt-shows" style={{ display: 'inline-flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" style={quietBtn} aria-pressed={showSpare} onClick={() => setShowSpare((v) => !v)} title="A faint tail after each bar, out to the last day it can finish before the job finishes later. The work that sets the finish has none.">
              {showSpare ? 'Hide spare days' : 'Show spare days'}
            </button>
            {peopleOf && (
              <button type="button" style={quietBtn} aria-pressed={showPeople} onClick={() => setShowPeople((v) => !v)} title="A strip under the rows: each week, the plan's busiest day against the daily log's.">
                {showPeople ? 'Hide people on site' : 'Show people on site'}
              </button>
            )}
          </span>
          <button type="button" style={quietBtn} onClick={() => setFolded(anyFolded ? new Set() : new Set(groups.map((g) => g.key)))}>
            {anyFolded ? 'Open all' : 'Fold all'}
          </button>
          {print && (
            <span data-tour="gc-gantt-files" style={{ display: 'inline-flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                style={{ ...quietBtn, ...(shown.length === 0 ? { opacity: 0.55, cursor: 'default' } : {}) }}
                disabled={shown.length === 0}
                onClick={() => setPrinting(true)}
                title={shown.length === 0 ? 'Nothing passes these filters, so there is nothing to print.' : 'Opens the chart as you see it on landscape pages, to print or save as a PDF.'}
              >
                Print or PDF
              </button>
              <button
                type="button"
                style={{ ...quietBtn, ...(all.length === 0 ? { opacity: 0.55, cursor: 'default' } : {}) }}
                disabled={all.length === 0}
                onClick={() => setExporting(true)}
                title="Saves the whole schedule as a spreadsheet, or as the file Microsoft Project and Primavera open. The filters do not change it."
              >
                Export
              </button>
            </span>
          )}
          {toolbarExtra}
        </div>
        {/* The filters carry their counts, so the row is the chart's summary too (GANTT_FEATURES G-13, G-18). */}
        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Show only</span>
          {FILTER_WORDS.map((f) => {
            const on = filters[f.key]
            const n = counts[f.key]
            const hot = (f.key === 'critical' || f.key === 'late') && n > 0
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={on}
                disabled={n === 0 && !on}
                title={f.title}
                onClick={() => setFilters((was) => ({ ...was, [f.key]: !was[f.key] }))}
                style={{
                  border: `1px solid ${on ? 'transparent' : 'var(--border)'}`,
                  borderRadius: 999,
                  padding: '0.2rem 0.65rem',
                  fontSize: '0.78rem',
                  cursor: n === 0 && !on ? 'default' : 'pointer',
                  opacity: n === 0 && !on ? 0.55 : 1,
                  fontWeight: on ? 600 : 400,
                  background: on ? 'var(--bg-blue-200)' : 'var(--surface)',
                  color: on ? 'var(--text-blue-800)' : 'var(--text-base)',
                }}
              >
                {f.label} <b style={{ color: on ? 'inherit' : hot ? 'var(--text-red-700)' : 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>{n}</b>
              </button>
            )
          })}
          {/* One company's work (G-13): the pills above then count only theirs. By company's order, the most late work first. */}
          {companies.length > 1 && (
            <select
              aria-label="One company"
              title="Show one company's work, and count only theirs."
              value={oneCompany ?? ''}
              onChange={(e) => setCompany(e.target.value === '' ? undefined : e.target.value)}
              style={{
                border: `1px solid ${oneCompany !== undefined ? 'transparent' : 'var(--border)'}`,
                borderRadius: 999,
                padding: '0.2rem 0.5rem',
                fontSize: '0.78rem',
                maxWidth: '100%',
                minWidth: 0,
                fontWeight: oneCompany !== undefined ? 600 : 400,
                background: oneCompany !== undefined ? 'var(--bg-blue-200)' : 'var(--surface)',
                color: oneCompany !== undefined ? 'var(--text-blue-800)' : 'var(--text-base)',
              }}
            >
              <option value="">Every company</option>
              {companies.map((c) => (
                <option key={c.company} value={c.company}>
                  {c.late > 0 ? `${c.company} · ${c.late} late` : c.company}
                </option>
              ))}
            </select>
          )}
          {anyFilter && (
            <>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Showing {shown.length} of {all.length}
              </span>
              <button
                type="button"
                style={{ ...quietBtn, border: 'none', color: 'var(--text-link)', padding: '0.2rem 0.2rem' }}
                onClick={showAll}
              >
                Show all
              </button>
            </>
          )}
        </div>
      </div>

      {by === 'company' && callList}

      {view === 'list' && <GcGanttList groups={ganttListGroups(shown, today, phases)} today={today} building={building} picked={picked} onPick={onPick} empty={nothingShown} />}

      {view === 'chart' && (
      <div
        ref={scroller}
        data-gantt-scroller="yes"
        role="region"
        aria-label="The schedule as a chart. Tab to a bar, then the arrow keys move between bars and along the weeks. Enter opens one."
        onKeyDown={onKeys}
        onScroll={(e) => {
          const el = e.currentTarget
          if (winFrame.current !== null) return
          winFrame.current = requestAnimationFrame(() => {
            winFrame.current = null
            if (el.clientHeight > 0) setWin({ top: el.scrollTop, height: el.clientHeight })
          })
        }}
        onPointerMove={(e) => {
          if (!linking) return
          const host = e.currentTarget.getBoundingClientRect()
          const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-gantt-bar]')
          const over = under?.getAttribute('data-gantt-bar') ?? null
          setLinking({ ...linking, x: e.clientX - host.left + e.currentTarget.scrollLeft, y: e.clientY - host.top + e.currentTarget.scrollTop, over: over && over !== linking.from ? over : null })
        }}
        onPointerUp={() => {
          if (!linking) return
          const { from, over } = linking
          setLinking(null)
          if (over && onLink) onLink(from, over)
        }}
        onPointerCancel={() => setLinking(null)}
        style={{ overflow: 'auto', maxHeight: 'min(76vh, 780px)', position: 'relative', cursor: linking ? 'crosshair' : undefined }}
      >
        <div style={{ width: labelW + width, position: 'relative', minHeight: layout.height, isolation: 'isolate' }}>
          {/* Behind the rows: the months' lines, and weekends and holidays tinted. Both are worked (the owner, 2026-10-05); the tint is to read the dates by. */}
          <div aria-hidden style={{ position: 'absolute', left: labelW, top: HEAD_H, width, bottom: 0, zIndex: -1 }}>
            {axis.months.map((mo) => (
              <span key={`ml${mo.at}`} style={{ position: 'absolute', left: mo.at * px, top: 0, bottom: 0, borderLeft: '1px solid var(--border)' }} />
            ))}
            {axis.marked.map((d) => (
              <span
                key={`d${d.at}`}
                style={{
                  position: 'absolute',
                  left: d.at * px,
                  width: px,
                  top: 0,
                  bottom: 0,
                  background: d.holiday ? 'var(--bg-amber-100)' : 'var(--bg-muted)',
                  opacity: d.holiday ? 0.7 : 0.55,
                }}
              />
            ))}
          </div>

          {/* The header stays while the chart scrolls down; the names stay while it scrolls sideways. */}
          <div style={{ display: 'flex', height: HEAD_H, position: 'sticky', top: 0, zIndex: 5, background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)' }}>
            <div style={{ ...label, zIndex: 6, background: 'var(--bg-subtle)', fontWeight: 600, justifyContent: 'space-between' }}>
              <span>Activity</span>
              {!phone && <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.72rem' }}>{building ? 'done · plan today' : 'planned'}</span>}
            </div>
            <div style={{ position: 'relative', width, fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              {axis.months.map((mo) => (
                <span key={mo.at} style={{ position: 'absolute', left: mo.at * px, top: 0, height: 22, width: mo.days * px, borderLeft: '1px solid var(--border-strong)', boxSizing: 'border-box', padding: '4px 0 0 5px', fontWeight: 700, color: 'var(--text-600)', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                  {mo.days * px > 96 ? mo.label : mo.days * px > 40 ? mo.label.slice(0, 3) : ''}
                </span>
              ))}
              {axis.ticks.map((t) => (
                <span key={t.at} style={{ position: 'absolute', left: t.at * px, top: 24, width: zoom === 'days' ? px : undefined, textAlign: zoom === 'days' ? 'center' : undefined, paddingLeft: zoom === 'days' ? 0 : 2, fontVariantNumeric: 'tabular-nums', fontWeight: t.strong ? 700 : 400, borderLeft: zoom === 'days' ? undefined : '1px solid var(--border)', boxSizing: 'border-box', height: 18, lineHeight: '18px' }}>
                  {t.label}
                </span>
              ))}
              {axis.marked.filter((d) => d.holiday).map((d) => (
                <span key={`h${d.at}`} title={`${d.holiday}. A working day like any other.`} style={{ position: 'absolute', left: d.at * px + px / 2 - 4, top: 38, width: 8, height: 5, borderRadius: 2, background: C.amber }} />
              ))}
              <span style={{ position: 'absolute', left: todayX, top: 23, transform: 'translateX(-50%)', background: C.blue, color: '#fff', fontWeight: 700, borderRadius: 999, padding: '0 7px', lineHeight: '18px', zIndex: 1 }}>today</span>
            </div>
          </div>

          <div style={{ display: 'flex', height: MS_H }}>
            <div style={{ ...label, background: 'var(--surface)', fontWeight: 600 }}>{phone ? 'Must meet' : 'Dates the job must meet'}</div>
            <div style={{ position: 'relative', width }}>
              {[...milestones]
                .sort((p, q) => (p.due < q.due ? -1 : 1))
                .map((r, i) => {
                  const late = r.state === 'late' || r.state === 'missed'
                  return (
                    <span
                      key={r.milestone.id}
                      title={`${r.milestone.label}: planned ${weekdayDate(r.milestone.planned)}${r.addedDays > 0 ? `, ${shortDate(r.due)} with ${r.addedDays} days by change order` : ''}${r.milestone.metOn ? `, met ${shortDate(r.milestone.metOn)}` : ''}`}
                      // Every other one a line lower, so labels near each other do not run together.
                      style={{ position: 'absolute', left: x(r.due) + px / 2 - 6, top: i % 2 === 0 ? 4 : 21, display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}
                    >
                      <span aria-hidden style={{ width: 11, height: 11, transform: 'rotate(45deg)', background: MS_COLORS[r.state], display: 'inline-block', flex: 'none' }} />
                      <span style={{ fontSize: '0.7rem', color: late ? 'var(--text-red-700)' : r.state === 'hit' ? 'var(--text-green-800)' : 'var(--text-600)', fontWeight: late ? 700 : 500 }}>
                        {r.milestone.label} · {shortDate(r.due)}
                        {late ? `, ${r.daysLate} days late` : r.state === 'hit' ? ', met' : ''}
                      </span>
                    </span>
                  )
                })}
            </div>
          </div>

          {/* Too many in one place (G-83): an amber band on each week a place has too many trades, the whole job whatever is filtered. */}
          {crowded && crowded.length > 0 && <GcCrowdedLane weeks={crowded} first={axis.first} px={px} labelW={labelW} width={width} phone={phone} rowH={ROW_H} />}

          {/* What the work waits on (G-73 to G-75): a row each, from the day it was asked for to the day it is expected or came, with the day the work needs it. */}
          {waitList.length > 0 && (
            <div>
              <div style={{ display: 'flex', height: GROUP_H, borderTop: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
                <div style={{ ...label, background: 'var(--bg-subtle)' }}>
                  <strong style={{ whiteSpace: 'nowrap' }}>What the work waits on</strong>
                  {!phone && <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>deliveries, decisions, permits, the utility</span>}
                </div>
                <div style={{ width }} />
              </div>
              {waitList.map((r) => {
                const wt = r.wait
                const k = waitKind(wt.kind)
                const from = wt.askedOn ?? (today < wt.expectedOn ? today : wt.expectedOn)
                const to = wt.doneOn ?? wt.expectedOn
                const start = from < to ? from : to
                const end = from < to ? to : from
                const wl = x(start)
                const ww = Math.max(px, (daysBetween(start, end) + 1) * px)
                const color = r.state === 'done' ? C.green : r.late ? C.red : C.violet
                const mark = (on: string, glyph: string, words: string) => (
                  <span key={`${wt.id}:${words}`} title={words} aria-label={words} style={{ position: 'absolute', left: x(on) + px / 2, top: ROW_H / 2, transform: 'translate(-50%, -50%)', fontSize: 10, lineHeight: 1, color, zIndex: 1 }}>
                    {glyph}
                  </span>
                )
                return (
                  <div key={wt.id} style={{ display: 'flex', height: ROW_H, borderTop: '1px solid var(--border)' }}>
                    <div style={{ ...label, background: 'var(--surface)', paddingLeft: '1.55rem', ...(phone ? phoneStack(false) : {}) }}>
                      <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', ...(phone ? phoneName('0.78rem', 1.2) : {}) }} title={`${k.label}: ${r.words}`}>
                        {wt.title}
                        {!phone && <span style={{ color: 'var(--text-muted)' }}> · {wt.who}</span>}
                      </span>
                      <Chip tone={r.tone} small={phone}>{r.stateWords}</Chip>
                    </div>
                    <div style={{ position: 'relative', width }}>
                      <span data-gantt-wait={wt.id} title={r.words} style={{ position: 'absolute', left: wl, width: ww, top: (ROW_H - 10) / 2, height: 10, borderRadius: 5, boxSizing: 'border-box', border: `1.5px ${wt.askedOn ? 'solid' : 'dashed'} ${color}`, background: r.state === 'done' ? 'var(--bg-green-200)' : 'var(--bg-violet-100)' }} />
                      {wt.askedOn && mark(wt.askedOn, '●', `${k.asked} ${shortDate(wt.askedOn)}`)}
                      {wt.shippedOn && mark(wt.shippedOn, '▲', `shipped ${shortDate(wt.shippedOn)}`)}
                      {mark(to, wt.doneOn ? '■' : '◆', wt.doneOn ? `${k.done} ${shortDate(wt.doneOn)}` : `expected ${shortDate(wt.expectedOn)}`)}
                      {r.neededBy && r.state !== 'done' && (
                        <span aria-hidden title={`The work needs it ${weekdayDate(r.neededBy)}`} style={{ position: 'absolute', left: x(r.neededBy) - 1, top: 4, height: ROW_H - 8, width: 0, borderLeft: `2px solid ${r.late ? C.red : C.violet}` }} />
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Only the rows in view are drawn (G-135); the rest keep their height as one spacer. */}
          {groups.map((g) => {
            const rows: ReactNode[] = []
            let skipped = 0
            const flush = () => {
              if (skipped > 0) rows.push(<div key={`sp:${g.key}:${rows.length}`} aria-hidden style={{ height: skipped }} />)
              skipped = 0
            }
            if (!folded.has(g.key)) {
              for (const b of g.bars) {
                if (drawn.has(b.id)) {
                  flush()
                  rows.push(barRow(b))
                } else skipped += ROW_H
                // A split line's parts (G-39), under it while its fold is open.
                if (!partsFolded.has(b.id)) {
                  for (const pt of partSpans(b.item.activity)) {
                    if (drawn.has(`${b.id}:${pt.part.id}`)) {
                      flush()
                      rows.push(partRow(b, pt))
                    } else skipped += PART_H
                  }
                }
              }
              flush()
            }
            return (
              <div key={g.key}>
                {groupRow(g)}
                {rows}
              </div>
            )
          })}
          {shown.length === 0 && (
            <div style={{ position: 'sticky', left: 0, width: 'min(100%, 40rem)', zIndex: 1 }}>
              <EmptyState compact {...nothingShown} />
            </div>
          )}
          {/* People on site per week (G-84), under the rows: the whole job, whatever is filtered or folded. */}
          {showPeople && people.length > 0 && <GcPeopleStrip weeks={people} first={axis.first} px={px} labelW={labelW} width={width} phone={phone} />}

          {/* Over the rows: the links, then today. Neither takes a press. */}
          <svg aria-hidden={!onUnlink} width={labelW + width} height={layout.height} style={{ position: 'absolute', left: 0, top: 0, zIndex: 2, pointerEvents: 'none' }}>
            {linking && layout.at.has(linking.from) && byId.get(linking.from) && (
              <path
                d={`M${labelW + x(byId.get(linking.from)!.item.activity.finish) + px + 6} ${layout.at.get(linking.from)} L${linking.x} ${linking.y}`}
                fill="none"
                stroke={linking.over ? C.blue : 'var(--text-muted)'}
                strokeWidth={1.6}
                strokeDasharray={linking.over ? undefined : '4 3'}
              />
            )}
            {/* From each wait to the work it holds (G-73 to G-75): dashed, red when it comes late. */}
            {waitList.flatMap((r) =>
              r.state === 'done'
                ? []
                : r.holds.flatMap((h) => {
                    const y1 = layout.waitAt.get(r.wait.id)
                    const y2 = layout.at.get(h.lineId)
                    const to = byId.get(h.lineId)
                    if (y1 === undefined || y2 === undefined || !to) return []
                    const x2 = labelW + x(r.wait.doneOn ?? r.wait.expectedOn) + px
                    const x1 = labelW + x(to.item.activity.start) - 1
                    return [<path key={`w:${r.wait.id}>${h.lineId}`} d={linkPath(x2, y1, x1, y2, ROW_H)} fill="none" stroke={r.late ? C.red : C.violet} strokeWidth={1.2} strokeDasharray="4 3" opacity={0.85} strokeLinejoin="round" />]
                  }),
            )}
            {links.map((l) => {
              const from = byId.get(l.from)
              const to = byId.get(l.to)
              const y1 = layout.at.get(l.from)
              const y2 = layout.at.get(l.to)
              if (!from || !to || y1 === undefined || y2 === undefined) return null
              const x2 = labelW + x(from.item.activity.finish) + px
              const x1 = labelW + x(to.item.activity.start) - 1
              const lit = hover && (hover.id === l.from || hover.id === l.to)
              const d = linkPath(x2, y1, x1, y2, ROW_H)
              const gap = to.item.activity.lag?.[l.from] ?? 0
              return (
                <g key={`${l.from}>${l.to}`}>
                  <path d={d} fill="none" stroke={l.critical ? C.red : lit ? C.blue : 'var(--text-muted)'} strokeWidth={l.critical || lit ? 1.7 : 1.1} opacity={hover ? (lit ? 1 : 0.25) : l.critical ? 0.9 : 0.6} strokeLinejoin="round" />
                  {gap !== 0 && (
                    <text x={x2 + 8} y={y1 - 4} fontSize={10} fill="var(--text-muted)">
                      {/* Below zero: it starts that many days before this finishes, side by side (G-82). */}
                      {gap > 0 ? `+${gap}` : `−${-gap}`}
                    </text>
                  )}
                  {/* The press target (G-34): a wide, unseen stroke over the line. */}
                  {onUnlink && (
                    <path
                      d={d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={10}
                      // While a new line is being drawn the old ones step aside, so the bar under the pointer is found.
                      style={{ pointerEvents: linking ? 'none' : 'stroke', cursor: 'pointer' }}
                      onClick={() => onUnlink(l.from, l.to)}
                    >
                      <title>{`${to.item.label} waits on ${from.item.label}${gap > 0 ? `, with ${gap} days of gap` : ''}. Press to take the wait off.`}</title>
                    </path>
                  )}
                </g>
              )
            })}
          </svg>
          <span aria-hidden style={{ position: 'absolute', left: labelW + todayX - 1, top: HEAD_H, bottom: 0, width: 2, background: C.blue, opacity: 0.7, zIndex: 2, pointerEvents: 'none' }} />
        </div>
      </div>

      )}

      {view === 'chart' && <GanttLegend building={building} canMove={Boolean(onMove)} spare={showSpare} people={showPeople && Boolean(peopleOf)} crowded={Boolean(crowded && crowded.length > 0)} parts={all.some((b) => (b.item.activity.parts ?? []).length > 0)} />}
      {view === 'chart' && hovered && hover && !drag && <GanttHoverCard bar={hovered} all={all} at={hover} building={building} today={today} lost={lost?.get(hovered.id) ?? []} said={lateSaid?.get(hovered.id)} log={logNotes?.get(hovered.id)} uninsured={uninsured?.get(hovered.id)} soon={earlier?.get(hovered.id) ?? null} realSpan={real?.get(hovered.id) ?? null} />}
      {view === 'chart' && partHover && !partDrag && byId.get(partHover.lineId) && <GanttPartHoverCard bar={byId.get(partHover.lineId)!} partId={partHover.partId} at={partHover} building={building} today={today} />}
      {printing && printInput && <GcGanttPrint input={printInput} {...(printFiling ? { filing: printFiling } : {})} onClose={() => setPrinting(false)} />}
      {exporting && printInput && <GcScheduleExport input={printInput} onClose={() => setExporting(false)} />}
    </div>
  )
}

function GanttLegend({ building, canMove, spare = false, people = false, crowded = false, parts = false }: { building: boolean; canMove: boolean; /** The spare-day tails are on (G-08). */ spare?: boolean; /** The people-on-site strip is on (G-84). */ people?: boolean; /** The lane of too many in one place shows (G-83). */ crowded?: boolean; /** A line on the chart is split into parts (G-39). */ parts?: boolean }) {
  const key = (style: CSSProperties, words: string) => (
    <span key={words} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
      <span aria-hidden style={{ display: 'inline-block', boxSizing: 'border-box', flex: 'none', ...style }} />
      {words}
    </span>
  )
  const bar: CSSProperties = { width: 20, height: 11, borderRadius: 3 }
  return (
    <div style={{ display: 'flex', gap: '0.35rem 1.1rem', flexWrap: 'wrap', padding: '0.55rem 0.75rem', fontSize: '0.74rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border)' }}>
      {building && key({ ...bar, background: 'var(--bg-green-200)', border: `1.5px solid ${C.green}` }, 'done')}
      {building && key({ ...bar, background: `linear-gradient(90deg, ${C.blue} 55%, var(--bg-blue-200) 55%)`, border: `1.5px solid ${C.blue}` }, 'under way: the dark part is done, and it should reach the today line')}
      {key({ ...bar, background: 'var(--bg-blue-tint)', border: `1.5px solid ${C.blue}` }, 'not started')}
      {key({ ...bar, background: 'var(--bg-blue-tint)', border: `2px solid ${C.red}` }, `${TIGHT_SPARE_DAYS} or fewer spare days: it sets the finish`)}
      {key({ ...bar, background: 'repeating-linear-gradient(135deg, var(--bg-amber-100) 0 4px, var(--surface) 4px 8px)', border: `1.5px solid ${C.amber}` }, "held by a submittal, a question, a change order not signed or the company's papers")}
      {key({ ...bar, background: 'var(--bg-violet-100)', border: `1.5px dashed ${C.violet}` }, 'an inspection')}
      {key({ ...bar, background: 'repeating-linear-gradient(135deg, var(--bg-violet-100) 0 4px, var(--surface) 4px 8px)', border: `1.5px dashed ${C.violet}`, borderLeft: 'none', borderRadius: '0 3px 3px 0' }, 'days a signed change order adds, not on the dates yet')}
      {building && key({ ...bar, background: 'var(--surface)', border: `1.5px dashed ${C.amber}`, borderLeft: 'none', borderRadius: '0 3px 3px 0' }, "a trade's new day from its portal, not on the dates yet")}
      {key({ width: 20, height: 8, borderRadius: 4, background: 'var(--bg-violet-100)', border: `1.5px solid ${C.violet}` }, 'what the work waits on: a delivery, a decision, a permit, the utility, from the day it was asked for to the day it is expected')}
      {key({ width: 20, height: 3, borderRadius: 2, background: 'var(--border-strong)' }, 'where it sat in the plan at Start')}
      {spare && key({ width: 20, height: 3, background: 'var(--bg-blue-200)', borderRight: `1.5px solid ${C.blue}` }, "a bar's spare days: how long it can slip before the job finishes later")}
      {people && key({ width: 20, height: 11, borderRadius: 2, border: '1.5px solid var(--text-muted)', background: `linear-gradient(90deg, var(--surface) 0 50%, ${C.blue} 50% 100%)` }, "people on site: the plan's busiest day each week, from each trade's count, beside the daily log's busiest day")}
      {crowded && key({ width: 20, height: 10, borderRadius: 5, border: `1.5px solid ${C.amber}`, background: 'var(--bg-amber-100)' }, `too many in one place: ${TRADES_IN_ONE_PLACE} trades or more on the same day, from the places kept on the bars`)}
      {building && key({ width: 20, height: 3, borderRadius: 2, background: C.green }, 'the days it really ran, as recorded')}
      {key({ width: 20, height: 7, borderRadius: 3, background: 'var(--border-strong)' }, 'a whole group, as one bar')}
      {key({ width: 10, height: 10, transform: 'rotate(45deg)', background: 'var(--text-muted)' }, 'a date the job must meet')}
      {key({ width: 12, height: 12, background: 'var(--bg-muted)', border: '1px solid var(--border)' }, 'a weekend')}
      {key({ width: 12, height: 12, background: 'var(--bg-amber-100)', border: '1px solid var(--border)' }, 'a holiday')}
      {building && key({ width: 12, height: 11, borderRadius: 2, background: 'repeating-linear-gradient(90deg, var(--text-base) 0 2px, var(--bg-blue-200) 2px 4px)', opacity: 0.7 }, 'a day lost to the weather, by the daily log')}
      <span>Every day is a working day, weekends and holidays too.</span>
      {parts && key({ width: 20, height: 8, borderRadius: 3, background: 'var(--bg-blue-tint)', border: `1.5px solid ${C.blue}` }, "a part of a split line, under its line. The line's dates and percent are its parts'")}
      {canMove && <span style={{ flexBasis: '100%', color: 'var(--text-600)' }}>Drag a bar to move it, or pull an end to change its length. Pull the small circle at a bar's end to another bar to make that one wait on it; press a line to take a wait off. Every change asks why before it saves. Press a bar to open it.</span>}
    </div>
  )
}

/** Everything about one bar, beside the pointer: its days, how far along, what it waits on and holds up. */
function GanttHoverCard({ bar, all, at, building, today, lost, said, log, uninsured, soon, realSpan }: { bar: GanttBar; all: GanttBar[]; at: { x: number; y: number }; building: boolean; today: string; lost: LostDay[]; said?: { finish: string; words: string } | undefined; log?: { note: string; words: string } | undefined; uninsured?: { note: string; words: string } | undefined; soon: { words: string } | null; realSpan: { start: string; finish: string } | null }) {
  const a = bar.item.activity
  const n = ganttNeighbors(all, bar.id)
  const note = barNote(bar, log, uninsured)
  const starts = daysBetween(today, a.start)
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const W = 300
  const row = (k: string, v: string, color?: string) => (
    <div key={k} style={{ display: 'grid', gridTemplateColumns: '5.6rem minmax(0, 1fr)', gap: '0.5rem' }}>
      <span style={{ color: 'var(--text-muted)' }}>{k}</span>
      <span style={color ? { color } : undefined}>{v}</span>
    </div>
  )
  return (
    <div
      role="tooltip"
      style={{
        position: 'fixed',
        left: Math.max(8, Math.min(at.x + 14, vw - W - 12)),
        top: at.y + 18 + 230 > vh ? Math.max(8, at.y - 240) : at.y + 18,
        width: W,
        zIndex: 1300,
        pointerEvents: 'none',
        background: 'var(--surface)',
        color: 'var(--text-base)',
        border: '1px solid var(--border-strong)',
        borderRadius: 8,
        boxShadow: '0 10px 26px rgba(0,0,0,0.18)',
        padding: '0.6rem 0.7rem',
        fontSize: '0.78rem',
        display: 'grid',
        gap: '0.25rem',
      }}
    >
      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'baseline', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: '0.86rem' }}>{bar.item.label}</strong>
        <Chip tone={bar.tone}>{bar.statusWords}</Chip>
      </div>
      <div style={{ color: 'var(--text-muted)', marginBottom: '0.15rem' }}>
        {bar.item.trade} · {bar.item.company}
      </div>
      {row('Planned', `${weekdayDate(a.start)} to ${weekdayDate(a.finish)}`)}
      {row('Takes', `${bar.workDays} ${bar.workDays === 1 ? 'day' : 'days'}${starts > 0 ? `, starts in ${starts}` : ''}`)}
      {a.place && row('Place', a.place)}
      {bar.holidays.length > 0 && row('Runs over', bar.holidays.join(', '))}
      {building && !a.inspection && row('Done', bar.status === 'done' ? '100%' : `${Math.round(bar.item.actual)}%, and the plan has ${Math.round(bar.item.plannedToday)}% by today`)}
      {bar.status !== 'done' && row('Spare', bar.critical ? 'None. A day lost here is a day lost on the finish.' : `${bar.spare} ${bar.spare === 1 ? 'day' : 'days'} before it moves the finish`, bar.tight ? 'var(--text-red-700)' : undefined)}
      {lastFinishDay(bar) && row('Can finish by', weekdayDate(lastFinishDay(bar)), bar.tight ? 'var(--text-red-700)' : undefined)}
      {bar.moved && row('At Start', `${shortDate(bar.item.baseline.start)} to ${shortDate(bar.item.baseline.finish)}`)}
      {a.actualStart && row('Really', actualWords(a) ?? '', 'var(--text-green-800)')}
      {a.notBefore && row('Not before', weekdayDate(a.notBefore))}
      {a.mustFinishBy && row('Must finish by', weekdayDate(a.mustFinishBy), a.finish > a.mustFinishBy ? 'var(--text-red-700)' : undefined)}
      {bar.coTail && row('Change order', bar.coTail.words, 'var(--text-violet-800)')}
      {lost.length > 0 && row('Lost', lostDaysWords(lost) ?? '', 'var(--text-amber-800)')}
      {said && row('Their word', said.words, 'var(--text-amber-800)')}
      {uninsured && row('Insurance', uninsured.words, 'var(--text-red-700)')}
      {log && row('Log', log.words, 'var(--text-amber-800)')}
      {soon && row('Could start', soon.words, 'var(--text-green-800)')}
      {realSpan && row('Real', `${shortDate(realSpan.start)} to ${shortDate(realSpan.finish)}`)}
      {note && !bar.coTail && note.words !== log?.note && note.words !== uninsured?.note && row('Note', note.words, note.color)}
      {n.waitsOn.length > 0 && row('Waits on', n.waitsOn.join(', '))}
      {n.holdsUp.length > 0 && row('Holds up', n.holdsUp.join(', '))}
      {a.finish < addDays(today, 1) && bar.status !== 'done' && !a.inspection && row('Due', a.finish === today ? 'Today' : weekdayDate(a.finish), 'var(--text-red-700)')}
    </div>
  )
}

/** Everything about one part of a split line (G-39), beside the pointer: its days, how far along against its own plan, its share. */
function GanttPartHoverCard({ bar, partId, at, building, today }: { bar: GanttBar; partId: string; at: { x: number; y: number }; building: boolean; today: string }) {
  const pt = partSpans(bar.item.activity).find((x) => x.part.id === partId)
  if (!pt) return null
  const standing = partStanding(pt, pt.part.pct, today)
  const plan = Math.round(plannedPct(pt.start, pt.finish, today))
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const W = 280
  const row = (k: string, v: string) => (
    <div key={k} style={{ display: 'grid', gridTemplateColumns: '5.6rem minmax(0, 1fr)', gap: '0.5rem' }}>
      <span style={{ color: 'var(--text-muted)' }}>{k}</span>
      <span>{v}</span>
    </div>
  )
  const really = pt.part.actualStart ? `Started ${weekdayDate(pt.part.actualStart)}${pt.part.actualFinish ? `, finished ${weekdayDate(pt.part.actualFinish)}` : ''}.` : null
  return (
    <div
      role="tooltip"
      style={{ position: 'fixed', left: Math.max(8, Math.min(at.x + 14, vw - W - 12)), top: at.y + 18 + 170 > vh ? Math.max(8, at.y - 180) : at.y + 18, width: W, zIndex: 1300, pointerEvents: 'none', background: 'var(--surface)', color: 'var(--text-base)', border: '1px solid var(--border-strong)', borderRadius: 8, boxShadow: '0 10px 26px rgba(0,0,0,0.18)', padding: '0.6rem 0.7rem', fontSize: '0.78rem', display: 'grid', gap: '0.25rem' }}
    >
      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'baseline', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: '0.86rem' }}>{pt.part.name}</strong>
        {building && <Chip tone={standing.tone}>{standing.words}</Chip>}
      </div>
      <div style={{ color: 'var(--text-muted)', marginBottom: '0.15rem' }}>
        A part of {bar.item.label} · {bar.item.company}
      </div>
      {row('Planned', `${weekdayDate(pt.start)} to ${weekdayDate(pt.finish)}`)}
      {row('Takes', `${pt.days} ${pt.days === 1 ? 'day' : 'days'}`)}
      {building && row('Done', pt.part.pct >= 100 ? '100%' : pt.start > today ? `${pt.part.pct}%. It starts ${weekdayDate(pt.start)}.` : `${pt.part.pct}%, and its own plan has ${plan}% by today`)}
      {row('Share', `${pt.part.share}% of ${bar.item.label}`)}
      {really && row('Really', really)}
    </div>
  )
}
