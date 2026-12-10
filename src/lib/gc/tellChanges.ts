/**
 * A change reaches the job's people, PR 5b: Tell the trades sends the two changes (punch list #494). The schedule's
 * press told a company its dates moved. It now also tells it of a change order the owner signed and of an RFI that was
 * answered, the changes `changesNotTold` names (`./changesToTell.ts`). This is the window's kernel: every company with
 * what it is told, the email each change goes as, and the words of the window and its press.
 *
 * No new kind of email. A signed change order goes as kind `change` under the key it was sent to sign with
 * (`<change order id>:change`, `changeEmail`), so a company that has that email is mailed nothing again and is only
 * recorded as told. An answered RFI goes as kind `answer` under `<rfi id>:rfiAnswer`. Pure: the rows are handed in.
 */
import { changesNotTold, type ChangeToTell, type CompanyChangeReceipt } from './changesToTell'
import { changeEmail, drawEmailFor } from './drawEmail'
import type { DrawTables } from './drawRows'
import { pt, type PortalLang } from './portalI18n'
import type { CompanyToTell } from './schedule/tellTrades'
import { companiesNotTold } from './schedule/tellWindow'
import { tradeMailLang, type TradeEmailLine } from './tradeEmail'
import type { ChangeOrder, GcProject, GcState, Partner, Rfi } from './types'
import { rfiLabel } from './buildingRfis'

/**
 * Change orders with their trade side laid over, for a reader that holds no board. The board's own is
 * `withTradeChanges` (`./drawRows.ts`), which is copied into the edge functions and so stays as it is: a line changed
 * there owes a deploy of every function that carries the copy.
 */
export function ordersWithTradeChanges(orders: readonly ChangeOrder[], tables: Pick<DrawTables, 'sowLines' | 'tradeSends'>): ChangeOrder[] {
  const sends = new Map(tables.tradeSends.map((t) => [t.change_order_id, t]))
  if (sends.size === 0) return [...orders]
  const keyById = new Map(tables.sowLines.map((l) => [l.id, l.scope_item_id ?? l.id]))
  return orders.map((co): ChangeOrder => {
    const send = sends.get(co.id)
    if (!send) return co
    return {
      ...co,
      tradeChange: {
        status: send.signed_on ? 'signed' : 'sent',
        sentOn: send.sent_on,
        signedOn: send.signed_on,
        sovLineId: send.sow_line_id ? (keyById.get(send.sow_line_id) ?? send.sow_line_id) : '',
      },
    }
  })
}

/** An answered RFI's email key: once per company. */
export const rfiAnswerEmailKey = (rfiId: string): string => `${rfiId}:rfiAnswer`

/** One change's email as the one sender takes it. */
export interface ChangeEmail {
  kind: 'change' | 'answer'
  key: string
  subject: string
  lines: TradeEmailLine[]
}

/** One change a company is told of, with the email it goes as. */
export interface ChangeTell {
  change: ChangeToTell
  email: ChangeEmail
}

/** One company in Tell the trades: its moved dates, its changes, or both. */
export interface TradeTell {
  partner: Partner
  /** Its moved dates, as the dates email groups them. Null: no move to tell it. */
  dates: CompanyToTell | null
  changes: ChangeTell[]
}

/**
 * What the schedule reads for the two changes: who was told of what, and the job's change orders whole. The schedule's
 * own change orders hide their money at 0 and carry no trade side, and a change order's email names its amount.
 */
export interface ChangesRead {
  receipts: readonly CompanyChangeReceipt[]
  orders: readonly ChangeOrder[]
}

// The email's own two sentences. They live here and not in the portal's words (`portalI18n.ts`), because only the
// office's screen writes them: the portal's words are copied into fourteen functions, and none of them reads these.
const SUBJECT: Record<PortalLang, string> = { en: '{rfi} on {project} has an answer', es: '{rfi} de {project} tiene respuesta' }
const PRESS: Record<PortalLang, string> = { en: 'In your portal, press {press}.', es: 'En su portal, presione {press}.' }

const fill = (text: string, vars: Record<string, string>): string => Object.entries(vars).reduce((out, [k, v]) => out.split(`{${k}}`).join(v), text)

/** An answered RFI's email: the question, the answer, and the press that says the company saw it. Null: not answered. */
export function rfiAnswerEmail(project: Pick<GcProject, 'name'>, rfi: Rfi, lang: PortalLang): ChangeEmail | null {
  if (!rfi.answer) return null
  return {
    kind: 'answer',
    key: rfiAnswerEmailKey(rfi.id),
    subject: fill(SUBJECT[lang], { rfi: rfiLabel(rfi), project: project.name }),
    lines: [pt(lang, 'mAnswerQ', { text: rfi.question }), pt(lang, 'mAnswerA', { text: rfi.answer.text }), fill(PRESS[lang], { press: pt(lang, 'changedSaw') })],
  }
}

/** The job with its change orders whole, as the two changes read them. */
export function projectWithOrders(project: GcProject, orders: readonly ChangeOrder[]): GcProject {
  return { ...project, changeOrders: [...orders].sort((a, b) => a.number - b.number) }
}

/** The email one change goes as, to one company. Null: none can be written, so the change is not offered. */
function emailFor(project: GcProject, change: ChangeToTell, lang: PortalLang): ChangeEmail | null {
  if (change.kind === 'rfi_answered') {
    const rfi = project.rfis?.find((r) => r.id === change.changeId)
    return rfi ? rfiAnswerEmail(project, rfi, lang) : null
  }
  const co = project.changeOrders?.find((c) => c.id === change.changeId)
  const to = co?.packageId ? drawEmailFor(project, co.packageId) : null
  const mail = co && to ? changeEmail({ ...to, lang }, co) : null
  return mail ? { kind: 'change', key: mail.key, subject: mail.subject, lines: mail.lines } : null
}

/** Companies with only moved dates to tell, as the press read before the two changes joined. */
export function datesOnlyTells(companies: readonly CompanyToTell[]): TradeTell[] {
  return companies.map((c) => ({ partner: c.partner, dates: c, changes: [] }))
}

/**
 * Every company Tell the trades has something for: a standing move it was not told, a signed change order or an
 * answered RFI it was not told, or both. The companies with moved dates come first, in the dates' own order. Without
 * a read of the changes (null) it is the dates alone.
 */
export function tradesToTell(state: GcState, project: GcProject, read: ChangesRead | null): TradeTell[] {
  const out = datesOnlyTells(companiesNotTold(state, project))
  if (!read) return out
  const whole = projectWithOrders(project, read.orders)
  for (const c of changesNotTold(state, whole, read.receipts)) {
    const lang = tradeMailLang(c.partner.lang)
    const changes = c.changes.flatMap((change): ChangeTell[] => {
      const email = emailFor(whole, change, lang)
      return email ? [{ change, email }] : []
    })
    if (changes.length === 0) continue
    const have = out.find((t) => t.partner.id === c.partner.id)
    if (have) have.changes = changes
    else out.push({ partner: c.partner, dates: null, changes })
  }
  return out
}

const counted = (n: number, one: string, many: string): string => (n === 1 ? `1 ${one}` : `${n} ${many}`)

/** "a and b" for two parts of a sentence. */
const both = (parts: string[]): string => parts.join(' and ')

/** What the window and its press say, from the companies it will tell. */
export interface TellWords {
  /** The window's title: the dates' own while only dates are in it. */
  title: string
  /** "2 moves and 1 change not told yet." */
  notTold: string
  /** How the emails go, under the title. */
  how: string
  /** "3 emails go out, …" beside the press. */
  emails: string
  /** The press's tooltip on the schedule. */
  tip: string
  moves: number
  changes: number
}

export function tellWords(tells: readonly TradeTell[]): TellWords {
  const moves = new Set(tells.flatMap((t) => t.dates?.moves.map((m) => m.id) ?? [])).size
  const changes = new Set(tells.flatMap((t) => t.changes.map((c) => `${c.change.kind}:${c.change.changeId}`))).size
  const mails = tells.reduce((n, t) => n + (t.dates ? 1 : 0) + t.changes.length, 0)
  const orders = tells.some((t) => t.changes.some((c) => c.email.kind === 'change'))
  const parts = [...(moves > 0 || changes === 0 ? [counted(moves, 'move', 'moves')] : []), ...(changes > 0 ? [counted(changes, 'change', 'changes')] : [])]
  return {
    title: changes > 0 ? 'Tell the trades what changed' : 'Tell the trades their dates moved',
    notTold: `${both(parts)} not told yet.`,
    how:
      changes > 0
        ? 'Each company gets one email for its moved days and one for each change, in its language. It answers from its portal.'
        : 'Each company gets one email, in its language, with its old and new days and why. It answers from its portal.',
    emails: orders
      ? `Up to ${counted(mails, 'email goes', 'emails go')} out, each with the company's portal link. A change order that was emailed to sign is not emailed again.`
      : `${counted(mails, 'email goes', 'emails go')} out, each with the company's portal link.`,
    tip:
      changes > 0
        ? 'Each company gets one email for its moved days. It gets one more for each signed change order and answered RFI.'
        : 'Each company whose days moved gets one email with its old and new days and why.',
    moves,
    changes,
  }
}

/** A company's chip in the window: "1 line", "2 changes", or both. */
export function tellChipWords(tell: TradeTell): string {
  return [...(tell.dates ? [counted(tell.dates.lines.length, 'line', 'lines')] : []), ...(tell.changes.length > 0 ? [counted(tell.changes.length, 'change', 'changes')] : [])].join(' · ')
}
