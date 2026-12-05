/**
 * Permits, the answers teach the sheet (punch list #464, step 5): where a person and the sheet disagree.
 * A pass of a permit the sheet puts in *We want it* is one disagreement. A keep of a permit it puts in
 * *Likely not a fit* is the other. *Acceptable* answered either way is none: the sheet has no view there.
 *
 * An answer is read against the sheet as it stands now, on the day the answer was given, so a change
 * kept on the sheet settles the disagreements it answers. The disagreements are sorted into patterns:
 * a pass by the reason its person pressed, a keep by the line of the sheet that put the permit in the
 * last band. Each pattern says its count and what its permits had in common.
 *
 * This file counts and says. The change a pattern offers is `sheetOffers.ts`. Pure: no React, no Supabase.
 */
import { pluralNoun } from '../batchWords'
import { val } from '../valuesInPlace'
import { BAND_WORDS, SHEET_LINES, sheetReadings, permitBand, type FitSheet, type LineReading, type PermitBand, type SheetLine } from './permitBand'
import { shortMoney, type ResearchPermitRow } from './permitResearch'
import { sheetKindNoun } from './permitSheet'
import { PASS_REASONS, daysBetween, type PassReasonCode, type SkimAnswer, type SkimCard, type SkimContext } from './permitSkim'

/** How far back the answers are read. */
export const LESSON_DAYS = 30

/** One permit a person answered, as the skim would deal it on the day of the answer. */
export type SheetAnswer = { card: SkimCard; ctx: SkimContext; answer: SkimAnswer; reasonCode: PassReasonCode | null }

const isPassReason = (code: string | null | undefined): code is PassReasonCode => PASS_REASONS.some((r) => r.code === code)

/**
 * A row's standing answer as the lessons read it. Investigating and pursuing are both a keep, and
 * *not for us* is a pass. A permit a plumber took is no answer on its fit, and neither is one put back.
 */
export function standingAnswer(row: Pick<ResearchPermitRow, 'verdict' | 'verdict_reason_code'>): { answer: SkimAnswer; reasonCode: PassReasonCode | null } | null {
  if (row.verdict === 'look' || row.verdict === 'approach') return { answer: 'keep', reasonCode: null }
  if (row.verdict === 'not_for_us') return { answer: 'pass', reasonCode: isPassReason(row.verdict_reason_code) ? row.verdict_reason_code : null }
  return null
}

export type LessonSide = 'passed_want' | 'kept_not_fit'
export type Disagreement = { side: LessonSide; answer: SheetAnswer; band: PermitBand; readings: LineReading[] }

/** The answers the sheet disagrees with, in the order they were handed in. */
export function sheetDisagreements(answers: readonly SheetAnswer[], sheet: FitSheet): Disagreement[] {
  const out: Disagreement[] = []
  for (const a of answers) {
    const band = permitBand(a.card, a.ctx, sheet)
    const side: LessonSide | null = a.answer === 'pass' && band.band === 'want' ? 'passed_want' : a.answer === 'keep' && band.band === 'not_fit' ? 'kept_not_fit' : null
    if (side) out.push({ side, answer: a, band, readings: sheetReadings(a.card, a.ctx, sheet) })
  }
  return out
}

/** A pattern: the disagreements of one side that share a reason, or the line that put them in the last band. */
export type LessonPattern = {
  /** `pass:too_far`, `pass:none`, `keep:distance`. Steady, so a screen can key on it. */
  key: string
  side: LessonSide
  reasonCode: PassReasonCode | null
  /** The line of the sheet a keep's permits were put in the last band by. Null for a pass. */
  line: SheetLine | null
  count: number
  /** The pattern as sentences, each value marked. */
  words: string
}

type Range = { low: number; high: number }
function rangeOf(values: readonly (number | null | undefined)[]): Range | null {
  const known = values.filter((v): v is number => v != null && Number.isFinite(v))
  if (known.length === 0) return null
  return { low: Math.min(...known), high: Math.max(...known) }
}

const timesWords = (n: number): string => `${val('count', n.toLocaleString('en-US'))} ${pluralNoun(['time', 'times'], n)}`
const each = (n: number): string => (n === 1 ? 'It was' : 'Each was')

function milesWords(group: readonly Disagreement[]): string {
  const r = rangeOf(group.map((d) => d.answer.card.miles))
  if (!r) return ''
  const span = r.low === r.high ? val('miles', String(r.low)) : `${val('miles', String(r.low))} to ${val('miles_high', String(r.high))}`
  return `${each(group.length)} ${span} ${r.low === r.high && r.low === 1 ? 'mile' : 'miles'} out.`
}

function moneyWords(group: readonly Disagreement[]): string {
  const r = rangeOf(group.map((d) => d.answer.card.row.declared_value))
  const low = r ? shortMoney(r.low) : null
  const high = r ? shortMoney(r.high) : null
  if (!r || !low || !high) return ''
  const subject = group.length === 1 ? 'It declared' : 'Each declared'
  return `${subject} ${low === high ? val('value', low) : `${val('value', low)} to ${val('value_high', high)}`}.`
}

function kindWords(group: readonly Disagreement[]): string {
  const kinds = [...new Set(group.map((d) => (d.answer.card.row.work_type ?? '').trim().toLowerCase()).filter(Boolean))]
  if (kinds.length === 0) return ''
  if (kinds.length === 1) return `${each(group.length)} ${val('kind', sheetKindNoun(kinds[0]!))}.`
  return `They were of ${val('kinds', String(kinds.length))} kinds of work.`
}

const builderOf = (d: Disagreement): string => (d.answer.card.row.builder_name ?? d.answer.card.row.contact ?? '').trim()

function builderWords(group: readonly Disagreement[]): string {
  const names = [...new Set(group.map(builderOf).filter(Boolean))]
  if (names.length === 0) return ''
  if (names.length === 1) return `${each(group.length)} for ${val('builder', names[0]!)}.`
  return `They were for ${val('builders', String(names.length))} builders.`
}

function ageWords(group: readonly Disagreement[]): string {
  const r = rangeOf(group.map((d) => daysBetween(d.answer.card.row.filed_on, d.answer.ctx.todayYmd)))
  if (!r) return ''
  const span = r.low === r.high ? val('days', String(r.low)) : `${val('days', String(r.low))} to ${val('days_high', String(r.high))}`
  return `${each(group.length)} filed ${span} ${r.low === r.high && r.low === 1 ? 'day' : 'days'} before its answer.`
}

const PASS_FACTS: Record<PassReasonCode, (group: readonly Disagreement[]) => string> = {
  too_far: milesWords,
  too_small: moneyWords,
  not_our_work: kindWords,
  not_this_builder: builderWords,
}

const KEEP_FACTS: Record<SheetLine, (group: readonly Disagreement[]) => string> = {
  kind: kindWords,
  size: moneyWords,
  distance: milesWords,
  builder: (group) => `${each(group.length)} for a builder the sheet reads as cold or marked Avoid.`,
  timing: ageWords,
  never: (group) => `${each(group.length)} under a name that only files permits for others.`,
}

function passWords(reasonCode: PassReasonCode | null, group: readonly Disagreement[]): string {
  const start = `${timesWords(group.length)} a permit in ${BAND_WORDS.want} was passed`
  if (!reasonCode) return `${start} with no reason given.`
  const reason = PASS_REASONS.find((r) => r.code === reasonCode)!.words.toLowerCase()
  return [`${start} as ${val('reason', reason)}.`, PASS_FACTS[reasonCode](group)].filter(Boolean).join(' ')
}

function keepWords(line: SheetLine | null, group: readonly Disagreement[]): string {
  const start = `${timesWords(group.length)} a permit in ${BAND_WORDS.not_fit} was kept.`
  return [start, line ? KEEP_FACTS[line](group) : ''].filter(Boolean).join(' ')
}

/** The line a keep is sorted under: the first of the lines that put its permit in the last band, in the sheet's order. */
function keptLine(d: Disagreement): SheetLine | null {
  return SHEET_LINES.find((line) => d.band.lowest.includes(line)) ?? null
}

/** The pattern a disagreement is sorted under: `pass:too_far`, `pass:none`, `keep:distance`. */
export function lessonKeyOf(d: Disagreement): string {
  return d.side === 'passed_want' ? `pass:${d.answer.reasonCode ?? 'none'}` : `keep:${keptLine(d) ?? 'none'}`
}

/**
 * The patterns, the passes first, then the keeps, each side with its most frequent first. A pass
 * with no reason pressed is a pattern of its own, last among the passes: it says nothing to learn from.
 */
export function lessonPatterns(disagreements: readonly Disagreement[]): LessonPattern[] {
  const groups = new Map<string, { side: LessonSide; reasonCode: PassReasonCode | null; line: SheetLine | null; group: Disagreement[] }>()
  for (const d of disagreements) {
    const reasonCode = d.side === 'passed_want' ? d.answer.reasonCode : null
    const line = d.side === 'kept_not_fit' ? keptLine(d) : null
    const key = lessonKeyOf(d)
    const held = groups.get(key)
    if (held) held.group.push(d)
    else groups.set(key, { side: d.side, reasonCode, line, group: [d] })
  }
  const patterns = [...groups.entries()].map(([key, g], at) => ({
    at,
    pattern: { key, side: g.side, reasonCode: g.reasonCode, line: g.line, count: g.group.length, words: g.side === 'passed_want' ? passWords(g.reasonCode, g.group) : keepWords(g.line, g.group) } satisfies LessonPattern,
  }))
  const rank = (p: LessonPattern): number => (p.side === 'passed_want' ? (p.reasonCode ? 0 : 1) : 2)
  return patterns.sort((a, b) => rank(a.pattern) - rank(b.pattern) || b.pattern.count - a.pattern.count || a.at - b.at).map((x) => x.pattern)
}

/** The heading over the patterns. "In the last 30 days the answers and the sheet disagreed 9 times". */
export function lessonsHeading(disagreements: number, days = LESSON_DAYS): string {
  return `In the last ${val('days', String(days))} days the answers and the sheet disagreed ${val('count', disagreements.toLocaleString('en-US'))} ${pluralNoun(['time', 'times'], disagreements)}`
}

/** The one line where nothing disagrees: how many answers were read, or that none was given. */
export function lessonsAgreeWords(answers: number, days = LESSON_DAYS): string {
  if (answers === 0) return `The answers teach the sheet once permits are answered. None was answered in the last ${val('days', String(days))} days.`
  if (answers === 1) return `The ${val('answers', '1')} permit answered in the last ${val('days', String(days))} days agrees with the sheet.`
  return `All ${val('answers', answers.toLocaleString('en-US'))} permits answered in the last ${val('days', String(days))} days agree with the sheet.`
}

/** What is counted, under the patterns. */
export function lessonsCountedWords(answers: number): string {
  return `Counted over the ${val('answers', answers.toLocaleString('en-US'))} ${pluralNoun(['permit', 'permits'], answers)} answered in that time, in every city. A pass of a permit in ${BAND_WORDS.want} is a disagreement. So is a keep of one in ${BAND_WORDS.not_fit}.`
}
