/**
 * A change reaches the job's people, PR 5: the trade's side (punch list #494, v2.9628). A trade company signs in
 * nowhere, so it is told by **Tell the trades** and reads its portal. This is the kernel for the two changes that
 * press gains beside a moved date: an owner's change order that was signed and sent to its trade, and an RFI that was
 * answered. It says which companies each one is told to (the sheet's call 5-1), which are not told yet, what a company
 * has not pressed **We saw it** on, and the office's count. The record is `gc_company_change_receipts`
 * (migration 20261209223000): one row for a change and a company. Pure: the rows are handed in.
 */
import { rfiLabel } from './buildingRfis'
import { partnerById } from './lookups'
import type { ChangeOrder, GcProject, GcState, Partner, Rfi } from './types'
import { shortDate } from './words'

export type CompanyChangeKind = 'change_order_signed' | 'rfi_answered'

/** The kinds the record keeps, as its check names them (`gc_company_change_receipts_kind_known`). */
export const COMPANY_CHANGE_KINDS: readonly CompanyChangeKind[] = ['change_order_signed', 'rfi_answered']

/** One company told of one change, as the screens read it. */
export interface CompanyChangeReceipt {
  id: string
  projectId: string
  companyId: string
  kind: CompanyChangeKind
  /** The change order's id or the RFI's id. */
  changeId: string
  /** The day Tell the trades sent it. */
  toldOn: string
  /** When the company pressed We saw it in its portal. Null: not yet. */
  seenAt: string | null
}

/** The columns a read of the record asks for. */
export const COMPANY_CHANGE_RECEIPT_COLUMNS = 'id, project_id, company_id, change_kind, change_id, told_on, seen_at'

const isKind = (v: unknown): v is CompanyChangeKind => v === 'change_order_signed' || v === 'rfi_answered'
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/** A row of the record as the table hands it back. Null: not a row this kernel knows, so the screen leaves it out. */
export function companyChangeReceiptFromRow(row: unknown): CompanyChangeReceipt | null {
  if (typeof row !== 'object' || row === null) return null
  const r = row as Record<string, unknown>
  const id = str(r.id)
  const projectId = str(r.project_id)
  const companyId = str(r.company_id)
  const changeId = str(r.change_id)
  const toldOn = str(r.told_on)
  if (!id || !projectId || !companyId || !changeId || !toldOn || !isKind(r.change_kind)) return null
  return { id, projectId, companyId, kind: r.change_kind, changeId, toldOn, seenAt: str(r.seen_at) }
}

export function companyChangeReceiptsFromRows(rows: readonly unknown[] | null | undefined): CompanyChangeReceipt[] {
  return (rows ?? []).flatMap((row) => {
    const r = companyChangeReceiptFromRow(row)
    return r ? [r] : []
  })
}

/** One change a company is told of: what it is, in the words the window and the email show. */
export interface ChangeToTell {
  kind: CompanyChangeKind
  changeId: string
  /** "Change order 4", "RFI-007". */
  label: string
  /** What changed, one sentence: the change order's description, or the question with its answer. */
  words: string
}

/** The company awarded a trade, when a hired one: never our own crew. */
function companyOfPackage(state: GcState, project: GcProject, packageId: string | null | undefined): Partner | undefined {
  const pkg = project.packages.find((k) => k.id === packageId)
  if (!pkg || pkg.selfPerform) return undefined
  const invite = pkg.invites.find((i) => i.id === pkg.awardedInviteId)
  return invite ? partnerById(state, invite.partnerId) : undefined
}

function sentence(text: string): string {
  const t = text.trim()
  return t === '' || /[.!?]$/.test(t) ? t : `${t}.`
}

export function changeOrderLabel(co: Pick<ChangeOrder, 'number'>): string {
  return `Change order ${co.number}`
}

/**
 * The companies a change order is told to (call 5-1): the company it was sent to as a change to its statement of
 * work, once the owner signed it. One not signed, or signed and never sent to its trade, is told to nobody.
 */
export function changeOrderCompanies(state: GcState, project: GcProject, co: ChangeOrder): Partner[] {
  if (co.status !== 'signed' || !co.tradeChange) return []
  const partner = companyOfPackage(state, project, co.packageId)
  return partner ? [partner] : []
}

/**
 * The companies an answered RFI is told to (call 5-1): the company that asked, and the companies awarded the work
 * it held. One still open is told to nobody.
 */
export function rfiCompanies(state: GcState, project: GcProject, rfi: Rfi): Partner[] {
  if (!rfi.answer) return []
  const out: Partner[] = []
  const add = (p: Partner | undefined) => {
    if (p && !out.some((x) => x.id === p.id)) out.push(p)
  }
  add(rfi.partnerId ? partnerById(state, rfi.partnerId) : undefined)
  for (const lineId of rfi.holds) {
    const activity = project.schedule?.activities.find((a) => a.lineId === lineId)
    if (activity && !activity.inspection) add(companyOfPackage(state, project, activity.packageId))
  }
  return out
}

function changeOrderToTell(co: ChangeOrder): ChangeToTell {
  return { kind: 'change_order_signed', changeId: co.id, label: changeOrderLabel(co), words: sentence(co.description) }
}

function rfiToTell(rfi: Rfi): ChangeToTell {
  return { kind: 'rfi_answered', changeId: rfi.id, label: rfiLabel(rfi), words: `${sentence(rfi.question)} ${sentence(rfi.answer?.text ?? '')}`.trim() }
}

/** A company with the changes it is told of. */
export interface CompanyChanges {
  partner: Partner
  changes: ChangeToTell[]
}

/** Every company with every change it should hear of, change orders by number and then RFIs by number. */
export function changesToTell(state: GcState, project: GcProject): CompanyChanges[] {
  const byPartner = new Map<string, CompanyChanges>()
  const add = (partner: Partner, change: ChangeToTell) => {
    const entry = byPartner.get(partner.id) ?? { partner, changes: [] }
    entry.changes.push(change)
    byPartner.set(partner.id, entry)
  }
  for (const co of [...(project.changeOrders ?? [])].sort((a, b) => a.number - b.number)) {
    for (const partner of changeOrderCompanies(state, project, co)) add(partner, changeOrderToTell(co))
  }
  for (const rfi of [...(project.rfis ?? [])].sort((a, b) => a.number - b.number)) {
    for (const partner of rfiCompanies(state, project, rfi)) add(partner, rfiToTell(rfi))
  }
  return [...byPartner.values()]
}

const sameChange = (r: CompanyChangeReceipt, companyId: string, c: Pick<ChangeToTell, 'kind' | 'changeId'>) => r.companyId === companyId && r.kind === c.kind && r.changeId === c.changeId

/** The companies with a change nobody has told them of yet, each with only those changes. */
export function changesNotTold(state: GcState, project: GcProject, receipts: readonly CompanyChangeReceipt[]): CompanyChanges[] {
  return changesToTell(state, project)
    .map((c) => ({ partner: c.partner, changes: c.changes.filter((change) => !receipts.some((r) => sameChange(r, c.partner.id, change))) }))
    .filter((c) => c.changes.length > 0)
}

/** What `gc_record_change_tells` takes for one company: each change in its email. */
export function changeTellsPayload(changes: readonly ChangeToTell[]): { kind: CompanyChangeKind; changeId: string }[] {
  return changes.map((c) => ({ kind: c.kind, changeId: c.changeId }))
}

/** A change a company was told of and has not pressed We saw it on, for its portal. */
export interface ChangedSince {
  receiptId: string
  change: ChangeToTell
  toldOn: string
}

/**
 * *Changed since you last opened*, for one company on one job: every change it was told of and has not pressed
 * **We saw it** on, the newest tell first. A receipt whose change is no longer on the job is left out.
 */
export function changedSince(state: GcState, project: GcProject, companyId: string, receipts: readonly CompanyChangeReceipt[]): ChangedSince[] {
  const mine = changesToTell(state, project).find((c) => c.partner.id === companyId)?.changes ?? []
  return receipts
    .filter((r) => r.projectId === project.id && r.companyId === companyId && r.seenAt === null)
    .flatMap((r) => {
      const change = mine.find((c) => c.kind === r.kind && c.changeId === r.changeId)
      return change ? [{ receiptId: r.id, change, toldOn: r.toldOn }] : []
    })
    .sort((a, b) => (a.toldOn === b.toldOn ? a.change.label.localeCompare(b.change.label) : a.toldOn < b.toldOn ? 1 : -1))
}

/** The office's line on one change: how many companies were told, how many pressed, and who has not. */
export interface CompaniesToldLine {
  /** "Told 2 companies on Dec 9. 1 has seen it." */
  words: string
  /** Each company that has not pressed We saw it, by name. */
  notSeen: string[]
  /** "Not yet: Brushline Painting and Hill Electric." when more than one company was told and some have not pressed. Null: the words already say it. */
  waiting: string | null
}

/** "a, b and c" */
function andList(words: string[]): string {
  return words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

/**
 * The office's count for one change (the card's decision 4, the trade's half): *Told 2 companies on Dec 9. 1 has seen
 * it.*, with the companies that have not. Null: nobody was told of it.
 */
export function companiesToldLine(state: GcState, change: Pick<ChangeToTell, 'kind' | 'changeId'>, receipts: readonly CompanyChangeReceipt[]): CompaniesToldLine | null {
  const told = receipts.filter((r) => r.kind === change.kind && r.changeId === change.changeId)
  if (told.length === 0) return null
  const seen = told.filter((r) => r.seenAt !== null).length
  const first = told.map((r) => r.toldOn).sort()[0] ?? ''
  const who = told.length === 1 ? (partnerById(state, told[0]?.companyId ?? '')?.company ?? '1 company') : `${told.length} companies`
  const seenWords = seen === 0 ? (told.length === 1 ? 'It has not said it saw it.' : 'None has said it saw it.') : seen === told.length ? (told.length === 1 ? 'It saw it.' : `All ${told.length} saw it.`) : `${seen} ${seen === 1 ? 'has' : 'have'} seen it.`
  const notSeen = told.filter((r) => r.seenAt === null).map((r) => partnerById(state, r.companyId)?.company ?? 'A company')
  return {
    words: `Told ${who} on ${shortDate(first)}. ${seenWords}`,
    notSeen,
    waiting: told.length > 1 && notSeen.length > 0 ? `Not yet: ${andList(notSeen)}.` : null,
  }
}

/** The office's words on a change that has a company to tell and none told (the card's pick 4 of 2026-12-10). */
export const NOT_TOLD_YET = 'Not told yet.'

/** The office's line on one change, told or not. */
export interface CompaniesToldOrNot extends CompaniesToldLine {
  /** "Not told yet: Hill Electric." when some companies were told and others it should reach were not. Null: none left, or none told. */
  notTold: string | null
}

/**
 * The office's line on one change, with the companies it should reach (`changesToTell`). Before **Tell the trades**
 * told anyone it reads *Not told yet.*. After it, `companiesToldLine`'s count, and the companies still to tell by name
 * when only some were told. Null: nobody was told and the change reaches no company, such as a change order not
 * signed or not sent to its trade, an RFI still open, or work that is our own.
 */
export function companiesToldOrNot(state: GcState, project: GcProject, change: Pick<ChangeToTell, 'kind' | 'changeId'>, receipts: readonly CompanyChangeReceipt[]): CompaniesToldOrNot | null {
  const reach = changesToTell(state, project)
    .filter((c) => c.changes.some((x) => x.kind === change.kind && x.changeId === change.changeId))
    .map((c) => c.partner)
  const told = companiesToldLine(state, change, receipts)
  if (!told) return reach.length > 0 ? { words: NOT_TOLD_YET, notSeen: [], waiting: null, notTold: null } : null
  const left = reach.filter((p) => !receipts.some((r) => sameChange(r, p.id, change))).map((p) => p.company)
  return { ...told, notTold: left.length > 0 ? `Not told yet: ${andList(left)}.` : null }
}
