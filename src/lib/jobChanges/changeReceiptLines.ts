/**
 * What each screen reads from the receipts of a change on a job (punch list #494, PR 3). The owner's picks of
 * 2026-12-08: a change is a line of the job's own thread, held at the top of **What's happening** until the person
 * presses **I saw it**. The Job Mode card gains one line under the job's name. The office reads one line that says
 * who was told and who has seen it, and names each one who has not, with the call beside the name.
 *
 * A reader's own receipts are their lines: the words are the ones their own push said. The office's line is counted
 * from every receipt of one change. Pure: the rows and today are handed in, and nothing here reads or writes.
 */
import { APP_CALENDAR_TZ, calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { isOfficeRole } from '../doorRoles'
import type { JobThreadEventActivityItem } from '../jobActivityEvent'
import { val } from '../valuesInPlace'
import type { JobChangeKind } from './changePushWords'
import type { ChangeReceipt, ReceiptPush } from './changeReceipts'
import { dayWord, daysFrom } from './days'

// ---------- The reader's own lines ----------

/** The press that says a person has read a change. */
export const I_SAW_IT = 'I saw it'
export const SAVING_I_SAW_IT = 'Saving…'

/** What a change is called on the job's own window, where the job is already named. */
const CHANGE_LABEL: Record<JobChangeKind, string> = {
  change_order_signed: 'The work changed',
  rfi_answered: 'A question is answered',
  day_moved: 'Your day moved',
}

/**
 * The label of a change's line. The push's title is *the job · what happened*, and the window already names the job,
 * so the label is what follows the job. A title with no such part reads the kind's own words.
 */
export function changeLineLabel(receipt: Pick<ChangeReceipt, 'changeKind' | 'title'>): string {
  const at = receipt.title.lastIndexOf(' · ')
  const tail = at >= 0 ? receipt.title.slice(at + 3).trim() : ''
  return tail ? tail.charAt(0).toUpperCase() + tail.slice(1) : CHANGE_LABEL[receipt.changeKind]
}

/** "2:13 PM" in the app's zone. */
function clock(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: APP_CALENDAR_TZ, hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(new Date(iso))
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('hour')}:${get('minute')} ${get('dayPeriod').toUpperCase()}`
}

/** The day and the time of an instant as its two values: no day for today, *yesterday*, else *Mon, Dec 7*. */
export function toldWhen(toldAt: string, nowIso: string): { day: string | null; time: string } | null {
  if (Number.isNaN(new Date(toldAt).getTime()) || Number.isNaN(new Date(nowIso).getTime())) return null
  const told = calendarYmdInAppTzFromIso(toldAt)
  const today = calendarYmdInAppTzFromIso(nowIso)
  const word = told === today ? null : daysFrom(today, told) === -1 ? 'yesterday' : dayWord(told, today)
  return { day: word, time: clock(toldAt) }
}

/** *Told today at 2:13 PM*, with each value marked for `ValueSentence`. Empty when the time does not read. */
export function toldWhenWords(toldAt: string, nowIso: string): string {
  const when = toldWhen(toldAt, nowIso)
  if (!when) return ''
  return when.day ? `Told ${val('day', when.day)} at ${val('time', when.time)}` : `Told today at ${val('time', when.time)}`
}

function newestFirst(a: ChangeReceipt, b: ChangeReceipt): number {
  return a.toldAt < b.toldAt ? 1 : a.toldAt > b.toldAt ? -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/** One person's receipts on one job, the newest first. With no job, on every job. */
export function receiptsOf(receipts: ReadonlyArray<ChangeReceipt>, userId: string | null | undefined, jobId?: string | null): ChangeReceipt[] {
  if (!userId) return []
  return receipts.filter((r) => r.userId === userId && (!jobId || r.jobId === jobId)).sort(newestFirst)
}

/** The changes a person was told of and has not pressed **I saw it** on, the newest first. */
export function unseenChanges(receipts: ReadonlyArray<ChangeReceipt>, userId: string | null | undefined, jobId?: string | null): ChangeReceipt[] {
  return receiptsOf(receipts, userId, jobId).filter((r) => r.seenAt == null)
}

/** The title over the held changes where the job's window has no What's happening section: at a desk. */
export const CHANGES_ON_THIS_JOB = 'Changed on this job'

/** One change held at the top of What's happening. */
export interface HeldChangeLine {
  /** The receipt's id: the row **I saw it** stamps. */
  id: string
  label: string
  /** What changed, as the push said it. */
  words: string
  /** When the person was told, marked for `ValueSentence`. */
  told: string
}

/** The lines held at the top of **What's happening** on one job: the reader's own changes not yet seen. */
export function heldChangeLines(receipts: ReadonlyArray<ChangeReceipt>, userId: string | null | undefined, jobId: string, nowIso: string): HeldChangeLine[] {
  return unseenChanges(receipts, userId, jobId).map((r) => ({ id: r.id, label: changeLineLabel(r), words: r.body || r.title, told: toldWhenWords(r.toldAt, nowIso) }))
}

/** The title over a GC project's changes on the Dashboard, for one of the project's own people. */
export const CHANGES_ON_YOUR_PROJECTS = 'Changed on your projects'

/** The project a change's title names: the words before *· what happened*. Empty when the title has no such part. */
export function changeTitlePlace(title: string): string {
  const at = title.lastIndexOf(' · ')
  return at > 0 ? title.slice(0, at).trim() : ''
}

/**
 * The lines the Dashboard holds for one of a GC project's own people: their changes on a project, on no job, not yet
 * seen. The Dashboard names no project around them, so the words open with the project's name.
 */
export function projectChangeLines(receipts: ReadonlyArray<ChangeReceipt>, userId: string | null | undefined, nowIso: string): HeldChangeLine[] {
  return unseenChanges(receipts, userId)
    .filter((r) => r.jobId == null)
    .map((r) => {
      const place = changeTitlePlace(r.title)
      const said = r.body || r.title
      return { id: r.id, label: changeLineLabel(r), words: place && r.body ? `${place}: ${said}` : said, told: toldWhenWords(r.toldAt, nowIso) }
    })
}

/** One change as a line of the job's thread, at the time the person was told. Seen or not, it stays in the thread. */
export interface ChangeThreadLine {
  id: string
  at: string
  label: string
  words: string
  seen: boolean
}

/** The reader's own changes on one job as lines of its thread, the newest first. */
export function changeThreadLines(receipts: ReadonlyArray<ChangeReceipt>, userId: string | null | undefined, jobId: string): ChangeThreadLine[] {
  return receiptsOf(receipts, userId, jobId).map((r) => ({ id: r.id, at: r.toldAt, label: changeLineLabel(r), words: r.body || r.title, seen: r.seenAt != null }))
}

/**
 * The reader's own changes as items of the job's thread, where every system line is one kind. The line reads what
 * happened and then the words the person was told. It is not money, so every role that reads the thread reads it.
 */
export function changeThreadItems(lines: ReadonlyArray<ChangeThreadLine>): JobThreadEventActivityItem[] {
  return lines.map((line) => ({
    kind: 'event' as const,
    event: { dedupeKey: `ev:job-change:${line.id}`, type: 'job_change' as const, occurredAt: line.at, actorName: null, summary: line.words && line.words !== line.label ? `${line.label}. ${line.words}` : line.label, financial: false },
  }))
}

/** One change after **I saw it**: the same receipts with that one stamped. A receipt already seen keeps its time. */
export function withChangeSeen(receipts: ReadonlyArray<ChangeReceipt>, receiptId: string, seenAt: string): ChangeReceipt[] {
  return receipts.map((r) => (r.id === receiptId && r.seenAt == null ? { ...r, seenAt } : r))
}

// ---------- The Job Mode card's line ----------

/** How many changes a person has not seen on one job, for the Job Mode card's line. */
export function unseenChangeCount(receipts: ReadonlyArray<ChangeReceipt>, userId: string | null | undefined, jobId: string | null | undefined): number {
  return jobId ? unseenChanges(receipts, userId, jobId).length : 0
}

/** *1 change*, *2 changes*; null for none, and then the card's line says nothing of changes. */
export function changesCountWords(count: number): string | null {
  const n = Math.floor(count)
  if (!Number.isFinite(n) || n <= 0) return null
  return `${n} ${n === 1 ? 'change' : 'changes'}`
}

/** The lead of the Job Mode card's one line. Cards 502, 503 and 507 write their own part on the same line. */
export const ON_THIS_JOB_NOW = 'On this job now'

/**
 * The Job Mode card's one line under the job's name: *On this job now · 2 changes*. Each card hands in its own part,
 * and a part with nothing to say is left out. Null when no part says anything, and then the card draws no line.
 */
export function onThisJobNowParts(parts: ReadonlyArray<string | null | undefined>): string[] | null {
  const said = parts.map((p) => (p ?? '').trim()).filter(Boolean)
  return said.length > 0 ? said : null
}

/** The same line as plain words, for a label a screen reader says. */
export function onThisJobNowWords(parts: ReadonlyArray<string | null | undefined>): string | null {
  const said = onThisJobNowParts(parts)
  return said ? [ON_THIS_JOB_NOW, ...said].join(' · ') : null
}

// ---------- The office's line ----------

/**
 * Who reads the office's line: the roles the table hands every receipt of a job, which are the office and the
 * estimators. Anyone else reads only their own row, and a line counted from one row would say one person was told.
 */
export function readsEveryChangeReceipt(role: string | null | undefined): boolean {
  return isOfficeRole(role) || role === 'estimator'
}

/** A person the office may call: their name and number as the roster has them. */
export interface ToldPerson {
  name: string | null
  phone: string | null
}

/** Why a person told of a change may not have seen it, from what became of their push. Empty when it was sent. */
const NOT_SEEN_WHY: Record<ReceiptPush, string> = {
  sent: '',
  held: 'held for their hours',
  no_device: 'no phone took the push',
  papers_owed: 'owes the job a paper',
}

/** One person on the office's line who has not pressed **I saw it**. */
export interface ToldLinePerson {
  userId: string
  name: string
  phone: string | null
  /** Why the push may not have reached them; empty when it was sent. */
  why: string
  /** The call's own words, *Call Dana*; null with no number to call. */
  call: string | null
}

/** The office's line for one change. */
export interface ToldLine {
  /** *Told 5 on this job at 2:13 PM. 4 have seen it.* with each value marked for `ValueSentence`. */
  words: string
  told: number
  seen: number
  /** Everyone told who has not pressed, in the roster's order of names. */
  notSeen: ToldLinePerson[]
  /** The people the change was for who were not told, because they still owe the job a paper. */
  papersOwed: ToldLinePerson[]
}

/** What the line says of a person who was not told: they owe the job a paper, and the job is shut to them until then. */
export const NOT_TOLD_PAPERS_OWED = 'not told, owes the job a paper'

/** What the line says of a person told who has not pressed and whose push was sent. */
export const NOT_SEEN_YET = 'has not seen it'

/** The words beside one name on the office's line: why they may not have seen it, or that they have not. */
export function toldPersonWords(person: Pick<ToldLinePerson, 'why'>): string {
  return person.why === NOT_SEEN_WHY.papers_owed ? NOT_TOLD_PAPERS_OWED : person.why ? `${NOT_SEEN_YET}, ${person.why}` : NOT_SEEN_YET
}

/** True while someone the change was for has not seen it: a row folded away as done still opens for it. */
export function changeNeedsCall(line: Pick<ToldLine, 'notSeen' | 'papersOwed'> | null | undefined): boolean {
  return !!line && line.notSeen.length + line.papersOwed.length > 0
}

/**
 * The office's line for each change of one kind on a job, keyed by the change's id. A change with no receipt has no
 * line: nobody was on the job to tell, or it was made before the sender kept receipts.
 */
export function toldLinesByChange(receipts: ReadonlyArray<ChangeReceipt>, changeKind: JobChangeKind, people: ReadonlyMap<string, ToldPerson>, nowIso: string): Map<string, ToldLine> {
  const byChange = new Map<string, ChangeReceipt[]>()
  for (const r of receipts) {
    if (r.changeKind !== changeKind) continue
    const list = byChange.get(r.changeId)
    if (list) list.push(r)
    else byChange.set(r.changeId, [r])
  }
  const lines = new Map<string, ToldLine>()
  for (const [changeId, rows] of byChange) {
    const line = toldLine(rows, people, nowIso)
    if (line) lines.set(changeId, line)
  }
  return lines
}

const NO_NAME = 'Someone'

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? ''
}

function lineKey(receipt: Pick<ChangeReceipt, 'changeKind' | 'changeId'>): string {
  return `${receipt.changeKind}:${receipt.changeId}`
}

/** The receipts of one change out of many. */
export function receiptsOfChange(receipts: ReadonlyArray<ChangeReceipt>, changeKind: JobChangeKind, changeId: string): ChangeReceipt[] {
  const key = lineKey({ changeKind, changeId })
  return receipts.filter((r) => lineKey(r) === key)
}

function person(receipt: ChangeReceipt, people: ReadonlyMap<string, ToldPerson>): ToldLinePerson {
  const who = people.get(receipt.userId)
  const name = (who?.name ?? '').trim() || NO_NAME
  const phone = (who?.phone ?? '').trim() || null
  return { userId: receipt.userId, name, phone, why: NOT_SEEN_WHY[receipt.push], call: phone ? `Call ${firstName(name) || name}` : null }
}

function seenWords(told: number, seen: number): string {
  if (seen <= 0) return 'Nobody has seen it yet.'
  if (seen >= told) return told === 1 ? `${val('count', '1')} has seen it.` : `All ${val('count', String(told))} have seen it.`
  return `${val('count', String(seen))} ${seen === 1 ? 'has' : 'have'} seen it.`
}

/**
 * The office's line for one change, from every receipt of it: how many were told and when, how many have seen it,
 * and each one who has not, by name. A person who still owes the job a paper was not told and is counted apart.
 * Null with no receipt, and then the screen draws no line: nobody was on the job to tell.
 */
export function toldLine(receipts: ReadonlyArray<ChangeReceipt>, people: ReadonlyMap<string, ToldPerson>, nowIso: string): ToldLine | null {
  if (receipts.length === 0) return null
  const told = receipts.filter((r) => r.push !== 'papers_owed')
  const owed = receipts.filter((r) => r.push === 'papers_owed')
  const byName = (a: ToldLinePerson, b: ToldLinePerson) => a.name.localeCompare(b.name) || a.userId.localeCompare(b.userId)
  const papersOwed = owed.map((r) => person(r, people)).sort(byName)
  if (told.length === 0) {
    return { words: 'Nobody on this job was told yet.', told: 0, seen: 0, notSeen: [], papersOwed }
  }
  const first = told.reduce((a, b) => (b.toldAt < a.toldAt ? b : a))
  const when = toldWhen(first.toldAt, nowIso)
  const seen = told.filter((r) => r.seenAt != null).length
  const at = when ? (when.day ? ` ${val('day', when.day)} at ${val('time', when.time)}` : ` at ${val('time', when.time)}`) : ''
  const words = `Told ${val('count', String(told.length))} on this job${at}. ${seenWords(told.length, seen)}`
  const notSeen = told.filter((r) => r.seenAt == null).map((r) => person(r, people)).sort(byName)
  return { words, told: told.length, seen, notSeen, papersOwed }
}
