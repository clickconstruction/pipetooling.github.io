/**
 * The Bridge's first screen as one model (punch list #303, PR 1): the tiles and the card *What to do now*.
 *
 * Three tiles say where the company stands: what the field made in the last full pay week, cash's low point against
 * the floor, and the narrowest step (the slowest step, by the most weeks waiting, until punch list #321). One card names
 * that step with the moves that would change it, each with its door.
 * The page draws two balances in place of the cash tile (`moneyCard.ts`); the Monday email draws all three.
 *
 * One rule from the cash story: when the forecast goes under the floor inside the window and the page may trust its
 * cash figure, cash leads. The first moves are cash moves, with the narrowest step as the move after them.
 *
 * The model is a pulse (punch list #334): it reads today and nothing else. Until then it also proposed a call for the
 * week, showed a recorded call against today and asked on Friday whether the step moved. No call was ever kept, and
 * the owner took the call off the page and then off the Monday email, so none of that is here any more.
 *
 * Nothing here is a new reading. The step is `buildStageFlow`'s, and the moves are `LINK_DESK`'s presets made
 * concrete with the page's own numbers. Every sentence passes the plain-words rule, and `weekCallBudget` counts what
 * the tiles and the card hold so a test can keep it short. Pure: no React, no Supabase.
 */
import type { CashForecast } from './cashForecast'
import { CALL_LINK_NAMES, isStageLink, shortUsd, type CallLink, type MoveKey } from './calls'
import { shortK, type Headline } from './headline'
import { LINK_DESK, type DeskMovePreset } from './linkDesk'
import { stageUsd, type StageFlow, type StageReading } from './stageFlow'
import { THIS_WEEK_DOORS } from './thisWeek'

/**
 * Moves on the card at a desk, and on a phone. A fourth is a list again. A step's proposal carries every move it has
 * (v2.6840), and the card shows the first of them: the step's desk lists the rest.
 */
export const WEEK_CALL_MOVES = 3
export const WEEK_CALL_MOVES_PHONE = 2

/**
 * Whether cash may lead the first screen. On since v2.6838: the owner said on 2026-11-10 that the
 * bank the page reads is the whole bank (punch list #303, the owner's call 2). It was off until
 * then, because a first screen that cries wolf teaches a person to stop looking. The accounts the
 * owner switches off (`cashAccounts.ts`) are left out of the figure the rule reads.
 */
export const WEEK_CASH_MAY_LEAD = true

/** What a phone's first screen may hold: the tiles and the card with its two moves. */
export const WEEK_FIRST_SCREEN_WORDS = 150
export const WEEK_FIRST_SCREEN_NUMBERS = 24

export type WeekTone = 'plain' | 'green' | 'red' | 'amber'

export type WeekBar = { share: number; current: boolean; waiting: boolean; label: string }

export type WeekTile = {
  id: 'made' | 'cash' | 'step'
  label: string
  value: string
  sub: string
  tone: WeekTone
  /** The eight pay weeks, on the made tile. */
  bars?: WeekBar[]
  /** The tile takes the whole row: cash, in a week it leads. */
  wide?: boolean
  /** On the cash tile: the accounts left out of cash on hand, in one sentence. */
  note?: string
  /** On the step tile (punch list #321, PR 3): the second line, what cash waits on, under the line on what growth waits on. */
  sub2?: string
}

export type WeekDoor = { to: string; label: string }

export type WeekMove = {
  key: MoveKey
  /** A cash move changes the day cash goes under the floor; a step move works the narrowest step. */
  kind: 'step' | 'cash'
  title: string
  why: string
  door: WeekDoor | null
  /** The number behind it today; null for a move the app cannot read. */
  then: number | null
}

/** The card's name, on the page and in the Monday email. */
export const WEEK_CARD_LABEL = 'What to do now'
/** The card's line while the five steps are not read yet. */
export const WEEK_NOT_READ_LINE = 'The list opens once they are.'

export type WeekCallModel = {
  /** The link the card is about. Null when nothing reads. */
  link: CallLink | null
  cashLeads: boolean
  tiles: WeekTile[]
  card: {
    label: string
    lead: string
    line: string
    moves: WeekMove[]
    tone: 'lit' | 'plain'
  }
}

export type WeekCallInput = {
  todayYmd: string
  /** The pay week today falls in. */
  weekStart: string
  headline: Headline | null
  forecast: Pick<CashForecast, 'days' | 'lowest' | 'floorUsd' | 'clearsFloor'> | null
  cashTodayUsd: number | null
  /** The accounts the owner switched off, in one sentence (`buildCashAccounts().note`); empty when every account counts. */
  cashNote?: string | null
  /** The cash figure is the bank's own balance and the owner trusts it as the whole bank. */
  cashMayLead: boolean
  flow: StageFlow | null
  /** Today's numbers behind the keyed moves: dollars for bill and chase, hours for approve, counts for price and pct. */
  moveNumbers: Partial<Record<MoveKey, number | null>>
  counts: { billJobs: number | null; lateInvoices: number | null }
  /** The soonest supply bills due on or before the low point: the one bill to ask more days on. */
  supplyDue: { usd: number; ymd: string; overdue?: boolean } | null
  dayLabel: (ymd: string) => string
}

const cap = (s: string): string => (s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}` : s)
const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many)
const count = (n: number): string => Math.round(n).toLocaleString('en-US')

/** A keyed number in words, with no dash for a missing one. */
function numberWords(key: MoveKey, v: number | null): string {
  if (v == null) return 'not read'
  if (key === 'bill' || key === 'chase') return shortUsd(v)
  if (key === 'approve') return `${count(v)} hours`
  return `${count(v)} ${plural(Math.round(v), 'job', 'jobs')}`
}

// ── the tiles ──────────────────────────────────────────────────────────────

function madeTile(h: Headline | null, thisWeekLeads: boolean): WeekTile {
  if (!h || h.weeks.length === 0) return { id: 'made', label: 'Made last week', value: 'not read', sub: 'The field’s weeks are not read yet.', tone: 'plain' }
  const closed = h.weeks.filter((w) => !w.current)
  const lastFull = closed[closed.length - 1] ?? null
  const max = Math.max(1, ...h.weeks.map((w) => Math.max(0, w.recordedUsd ?? 0)))
  const bars: WeekBar[] = h.weeks.map((w) => ({ share: Math.max(0, w.recordedUsd ?? 0) / max, current: w.current, waiting: w.waiting, label: w.label }))
  const range = h.settled ? `${h.settled.count} settled ${plural(h.settled.count, 'week', 'weeks')} ran ${shortK(h.settled.lowUsd)} to ${shortK(h.settled.highUsd)}.` : 'No week is settled yet.'
  if (thisWeekLeads || !lastFull) {
    const w = h.thisWeek
    return {
      id: 'made',
      label: 'Made this week so far',
      value: w.recordedUsd == null ? 'no hours yet' : `${shortK(w.recordedUsd)}${w.pendingHours > 0 ? ' ≈' : ''}`,
      sub: lastFull && lastFull.recordedUsd != null ? `Last week was ${shortK(lastFull.recordedUsd)}.` : range,
      tone: 'plain',
      bars,
    }
  }
  return {
    id: 'made',
    label: 'Made last week',
    value: lastFull.recordedUsd == null ? 'no hours' : `${shortK(lastFull.recordedUsd)}${lastFull.waiting ? ' ≈' : ''}`,
    sub: lastFull.waiting ? `${count(lastFull.pendingHours)} hours still wait on approval.` : range,
    tone: 'plain',
    bars,
  }
}

/** The first forecast day with cash under the floor, or today when it already is. */
export function firstDayUnderFloor(forecast: Pick<CashForecast, 'days' | 'floorUsd'>, cashTodayUsd: number | null, todayYmd: string): { ymd: string; offset: number } | null {
  if (cashTodayUsd != null && cashTodayUsd < forecast.floorUsd) return { ymd: todayYmd, offset: 0 }
  const d = forecast.days.find((x) => x.cashUsd < forecast.floorUsd)
  return d ? { ymd: d.ymd, offset: d.offset } : null
}

/** "today", "tomorrow", "in 9 days", "in 2 weeks". */
export function whenWords(offset: number): string {
  if (offset <= 0) return 'today'
  if (offset === 1) return 'tomorrow'
  if (offset < 14) return `in ${offset} days`
  return `in ${Math.round(offset / 7)} weeks`
}

function cashTile(input: WeekCallInput, leads: boolean): WeekTile {
  const f = input.forecast
  if (!f) return { id: 'cash', label: 'Cash low point, 8 weeks', value: 'not read', sub: 'Cash on hand is not read yet.', tone: 'plain' }
  const floor = shortK(f.floorUsd)
  // The accounts left out ride on the tile, so a lower figure is never a silent one.
  const note = input.cashNote ? { note: input.cashNote } : {}
  if (f.clearsFloor) return { id: 'cash', label: 'Cash low point, 8 weeks', value: shortK(f.lowest.cashUsd), sub: `On ${input.dayLabel(f.lowest.ymd)}. The floor is ${floor}.`, tone: 'green', ...note }
  const first = firstDayUnderFloor(f, input.cashTodayUsd, input.todayYmd)
  const from = first && first.offset > 0 ? `from ${input.dayLabel(first.ymd)}` : 'today'
  if (!leads) return { id: 'cash', label: 'Cash low point, 8 weeks', value: shortK(f.lowest.cashUsd), sub: `On ${input.dayLabel(f.lowest.ymd)}. Under the ${floor} floor ${from}.`, tone: 'red', ...note }
  // "The bank has" is only true when every account counts.
  const bank = input.cashTodayUsd == null ? '' : input.cashNote ? ` Cash on hand is ${shortK(input.cashTodayUsd)} today.` : ` The bank has ${shortK(input.cashTodayUsd)} today.`
  const goes = first && first.offset > 0 ? `Cash goes under ${floor} on ${input.dayLabel(first.ymd)}.` : input.cashTodayUsd != null && input.cashTodayUsd >= f.floorUsd ? `Today’s forecast falls below ${floor} after reserves.` : `Cash is under the ${floor} floor.`
  return { id: 'cash', label: 'Cash comes first this week', value: `Under the floor ${whenWords(first?.offset ?? 0)}`, sub: `${goes}${bank}`, tone: 'red', wide: true, ...note }
}

/** A card's pace line as a sentence: "The office bills $19k a week." */
const paceSentence = (f: StageReading['flow'][number]): string => `${cap(f.who)} ${f.usd} ${f.tail ?? 'a week'}.`

/**
 * The lit step's paces in short sentences (punch list #321, PR 3): a feeder's own pace and the field's, a pile step's
 * out and in, in the words its card uses. The dollars a week say why it is the narrowest; the weeks stay on the card.
 */
function stepPaces(s: StageReading, field: StageReading | null): string {
  if (s.id === 'market' || s.id === 'sales') {
    const own = s.paceUsd != null ? (s.id === 'market' ? `Market is worth ${stageUsd(s.paceUsd)} a week.` : `Sales sold ${stageUsd(s.paceUsd)} a week.`) : `${cap(s.weeksText)}.`
    return field?.paceUsd != null ? `${own} The field builds ${stageUsd(field.paceUsd)} a week.` : own
  }
  const [inn, out] = s.flow
  return [out ? paceSentence(out) : '', inn ? paceSentence(inn) : ''].filter(Boolean).join(' ')
}

/**
 * The step tile (punch list #321, PR 3): two lines under the step's name. The first says what growth waits on, the
 * narrowest step with its paces. The second says what cash waits on: Collect, with what customers pay of what is
 * billed a week, since the last step before the bank is where cash waits whichever step is narrowest. In a week
 * customers pay more than is billed, the two paces are said apart, since *of the* would name a share over the whole.
 * When Collect is itself the narrowest, one line says both.
 */
function stepTile(flow: StageFlow | null): WeekTile {
  const s = flow?.stages.find((x) => x.id === flow.linkId) ?? null
  if (!s) return { id: 'step', label: 'Narrowest step', value: 'not read', sub: 'The five steps are not read yet.', tone: 'plain' }
  const field = flow?.stages.find((x) => x.id === 'build') ?? null
  const collect = flow?.stages.find((x) => x.id === 'collect') ?? null
  const growth = `${s.id === 'collect' ? 'Growth and cash wait' : 'Growth waits'} on ${s.name}. ${stepPaces(s, field)}`.trim()
  const [billed, paid] = collect?.readable ? collect.flow : []
  const paidLeads = paid?.perWeekUsd != null && billed?.perWeekUsd != null && paid.perWeekUsd > billed.perWeekUsd
  const cashPaces = billed && paid ? (paidLeads ? `${paceSentence(paid)} ${paceSentence(billed)}` : `${cap(paid.who)} ${paid.usd} of the ${billed.usd} billed a week.`) : ''
  const cash = s.id !== 'collect' && cashPaces ? `Cash waits on Collect. ${cashPaces}` : null
  return { id: 'step', label: 'Narrowest step', value: s.name, sub: growth, tone: 'red', ...(cash ? { sub2: cash } : {}) }
}

// ── the proposal ───────────────────────────────────────────────────────────

/** A desk preset made concrete with today's number; null when its number is zero, so the move has nothing to do. */
function concreteMove(preset: DeskMovePreset, input: WeekCallInput, kind: WeekMove['kind']): WeekMove | null {
  const base = { key: preset.key, kind }
  if (preset.key === 'other') return { ...base, title: preset.title, why: '', door: null, then: null }
  const n = input.moveNumbers[preset.key] ?? null
  if (n == null || n <= 0) return null
  if (preset.key === 'bill') {
    const jobs = input.counts.billJobs
    return { ...base, title: jobs && jobs > 0 ? `Bill the ${count(jobs)} finished ${plural(jobs, 'job', 'jobs')}.` : 'Bill the finished work.', why: `${shortUsd(n)} is finished and not billed.`, door: THIS_WEEK_DOORS.stages, then: n }
  }
  if (preset.key === 'chase') {
    const late = input.counts.lateInvoices
    return { ...base, title: late && late > 0 ? `Chase the ${count(late)} late ${plural(late, 'invoice', 'invoices')}.` : 'Chase the late invoices.', why: `${shortUsd(n)} is past its day.`, door: THIS_WEEK_DOORS.billing, then: n }
  }
  if (preset.key === 'approve') return { ...base, title: `Approve the ${count(n)} hours waiting.`, why: 'The week reads low until then.', door: THIS_WEEK_DOORS.approvals, then: n }
  if (preset.key === 'price') return { ...base, title: `Price the ${count(n)} ${plural(Math.round(n), 'job', 'jobs')} with no price.`, why: 'Their hours earn nothing until then.', door: THIS_WEEK_DOORS.jobs, then: n }
  return { ...base, title: `Set a percent on the ${count(n)} ${plural(Math.round(n), 'job', 'jobs')} without one.`, why: 'They read as half done until then.', door: THIS_WEEK_DOORS.jobs, then: n }
}

/** A link's moves, the ones with a number first: they have a door. */
export function proposedMoves(link: CallLink, input: WeekCallInput, kind: WeekMove['kind'] = 'step'): WeekMove[] {
  const presets = LINK_DESK[link].moves
  const keyed = presets.filter((p) => p.key !== 'other')
  const words = presets.filter((p) => p.key === 'other')
  return [...keyed, ...words].map((p) => concreteMove(p, input, kind)).filter((m): m is WeekMove => m !== null)
}

export type DeskMove = {
  title: string
  /** Today's number behind it: "$142k today", "4 today"; null for a move the app cannot read. */
  today: string | null
  onCall: boolean
}

/**
 * Every move a step would ask for, for its desk to list (v2.6840): the card shows the first three, two on a phone, and
 * a step can have more. `onCard` is what the card holds: the rows it shows.
 * A move with a number matches by its kind, since its sentence changes with the number; the rest match by their words.
 */
export function deskMoves(link: CallLink, input: WeekCallInput, onCard: ReadonlyArray<Pick<WeekMove, 'key' | 'title'>>): DeskMove[] {
  return proposedMoves(link, input).map((m) => ({
    title: m.title,
    today: m.key !== 'other' && m.then != null ? `${numberWords(m.key, m.then)} today` : null,
    onCall: onCard.some((c) => (m.key === 'other' ? c.title === m.title : c.key === m.key)),
  }))
}

function cashMoves(input: WeekCallInput, step: StageReading | null): WeekMove[] {
  const out: WeekMove[] = []
  const chase = concreteMove({ key: 'chase', title: '' }, input, 'cash')
  if (chase) out.push({ ...chase, why: `${shortUsd(chase.then ?? 0)} is late. The forecast leans on it.` })
  if (input.supplyDue && input.supplyDue.usd > 0) {
    out.push({ key: 'other', kind: 'cash', title: 'Ask the supply houses for more days.', why: input.supplyDue.overdue ? `${shortUsd(input.supplyDue.usd)} in supply bills is overdue.` : `${shortUsd(input.supplyDue.usd)} of supply bills is due ${input.dayLabel(input.supplyDue.ymd)}.`, door: null, then: null })
  }
  if (out.length === 0) out.push({ key: 'other', kind: 'cash', title: 'Delay what can wait. Spend nothing on other links.', why: '', door: null, then: null })
  const first = step ? proposedMoves(step.id, input, 'step').find((m) => m.key !== 'chase') : null
  if (first) out.push(first)
  return out.slice(0, WEEK_CALL_MOVES)
}

// ── the model ──────────────────────────────────────────────────────────────

export function buildWeekCall(input: WeekCallInput): WeekCallModel {
  const fifthDay = new Date(Date.parse(`${input.weekStart}T00:00:00Z`) + 5 * 86_400_000).toISOString().slice(0, 10)
  const flow = input.flow
  const step = flow?.stages.find((x) => x.id === flow.linkId) ?? null
  const under = input.forecast != null && !input.forecast.clearsFloor
  const cashLeads = input.cashMayLead && under

  const made = madeTile(input.headline, input.todayYmd >= fifthDay)
  const cash = cashTile(input, cashLeads)
  const stepT = stepTile(flow)
  const tiles = cash.wide ? [cash, made, stepT] : [made, cash, stepT]

  if (cashLeads && input.forecast) {
    const first = firstDayUnderFloor(input.forecast, input.cashTodayUsd, input.todayYmd)
    const floor = shortK(input.forecast.floorUsd)
    const goes = first && first.offset > 0 ? `Cash goes under ${floor} on ${input.dayLabel(first.ymd)}.` : input.cashTodayUsd != null && input.cashTodayUsd >= input.forecast.floorUsd ? `Today’s forecast falls below ${floor} after reserves.` : `Cash is under the ${floor} floor.`
    const still = step ? ` ${step.name} is still the narrowest step.` : ''
    return { link: 'capital', cashLeads, tiles, card: { label: WEEK_CARD_LABEL, lead: 'Keep cash above the floor.', line: `${goes}${still}`, moves: cashMoves(input, step), tone: 'lit' } }
  }

  const link: CallLink | null = flow?.linkId ?? null
  if (!link) {
    return { link: null, cashLeads, tiles, card: { label: WEEK_CARD_LABEL, lead: 'The five steps are not read yet.', line: WEEK_NOT_READ_LINE, moves: [], tone: 'plain' } }
  }
  const name = CALL_LINK_NAMES[link]
  const stage = isStageLink(link) ? (flow?.stages.find((x) => x.id === link) ?? null) : null
  // The pile, then its first two paces: why it waits. A feeder has no pace lines, so its pace and the field's stand in
  // (punch list #321, PR 3). The weeks stay on the step's card, so the card at the top does not say them again.
  const feeder = stage?.readable && stage.flow.length === 0 ? [stage.weeksText, stage.weeksText2 ?? ''].filter(Boolean).map((t) => ` ${cap(t)}.`).join('') : ''
  const paces = stage ? stage.flow.slice(0, 2).map((f) => ` ${paceSentence(f)}`).join('') || feeder : ''
  const line = stage && stage.readable ? `${cap(stage.pile.headline)}.${paces}` : stage ? 'The app does not read this step yet.' : ''
  return { link, cashLeads, tiles, card: { label: WEEK_CARD_LABEL, lead: `${name} is the narrowest step.`, line, moves: proposedMoves(link, input), tone: 'lit' } }
}

// ── the budget ─────────────────────────────────────────────────────────────

/** Every sentence the tiles and the card print on a phone, in order. */
export function weekCallWords(model: WeekCallModel, moves: number = WEEK_CALL_MOVES_PHONE): string[] {
  const out: string[] = []
  for (const t of model.tiles) out.push(t.label, t.value, t.sub, t.sub2 ?? '', t.note ?? '')
  out.push(model.card.label, model.card.lead, model.card.line)
  for (const m of model.card.moves.slice(0, moves)) out.push(m.title, m.why)
  return out.filter((s) => s.trim().length > 0)
}

const NUMBER = /\$?\d[\d,.]*\s?(k|M|h|%)?/g

/** The words and the numbers on a phone's first screen, for the budget test. */
export function weekCallBudget(model: WeekCallModel): { words: number; numbers: number } {
  const text = weekCallWords(model).join(' ')
  return { words: text.trim().split(/\s+/).filter(Boolean).length, numbers: (text.match(NUMBER) ?? []).length }
}
