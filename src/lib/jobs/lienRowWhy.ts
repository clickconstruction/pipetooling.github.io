/**
 * Why a row is on the Lien desk's To do list, and what happens next, in one or two plain sentences (punch list
 * #460; the owner's words of 2026-11-30: *do as much of the thinking for the user and … hand them an easy decision*).
 *
 * A row said its stage (*A window closed with nothing recorded*) and its one fact. It did not say what follows from
 * that or what to decide. This is the sentence for every kind of row `buildLienNextUp` makes: where the paper
 * stands, then what the next act does or what the day means. `buildLienNextUp` writes it on the row as `why`, from
 * the facts it has in hand at that row, so the sentence never has to be read back out of the row's other words.
 *
 * - A value inside a sentence is marked with `val` (`valuesInPlace.ts`): a day, a count, a name, the months, an
 *   amount, or a fact another kernel worded. A screen draws it apart with `ValueSentence`; `plainSentence` reads
 *   it plain.
 * - The sentence says what the count shows and what the paper can or cannot do. It never says a right is lost
 *   (the card's call 4): the app counts the days and does not judge the law (`lienClosedEnd.ts`).
 * - Where `lienActWords.ts` already says where a paper stands, its sentence is used and not written twice.
 * - Every sentence is held to `plainWords.ts` by the test beside this file.
 *
 * Pure. No screen reads `why` yet: the row's words on the list are a later step of the same card.
 */
import { val } from '../valuesInPlace'
import { formatYmdMonthDay } from './billedExpectedPay'
import { lienActFor } from './lienActWords'
import type { LienAffidavitGateKey } from './lienDeskAffidavits'
import type { LienAffidavitNoticeStanding } from './lienAffidavitNoticeStanding'
import type { LienNextUpAction, LienNextUpKind } from './lienNextUp'
import type { LienServeStage } from './lienServeStage'

/** The kinds a sentence marks its values with. */
export type LienRowWhyValue = 'day' | 'count' | 'name' | 'months' | 'amount' | 'fact'

export type LienRowWhyInput = {
  paper: LienNextUpKind
  action: LienNextUpAction
  /** This viewer has the row's press. For an approval: the viewer is the leader the paper waits on. */
  canMove?: boolean
  /** The leader the paper waits on, by name; absent or blank reads *the leader*. */
  leader?: string | null
  /** The row's last day (YYYY-MM-DD); null or absent when it has none. */
  dueOn?: string | null
  /** The months a notice is for, as `describeNoticeMonths` words them: *September 2026*. */
  months?: string | null
  /** A draft row: a notice is on record and `months` still has none (punch list #353). */
  owedOnRecord?: boolean
  /** A draft row: an earlier window closed with nothing sent. */
  windowClosed?: boolean
  /** An approval: the day the paper was sent for it (YYYY-MM-DD). */
  sentOn?: string | null
  /** How many days a paper sent for approval has waited (v2.9134): the row said it beside its stage, and the sentence keeps it. */
  waitedDays?: number | null
  /** What the job shows of retainage nobody recorded, a part a string (v2.9134): *$2,460.00 looks held*, *3 bills paid at 90%*. */
  evidence?: ReadonlyArray<string>
  /** A signature: the approval was the leader's spoken word. */
  onWord?: boolean
  /** A signature to confirm: by his code on someone's screen, or by pen as someone recorded it. */
  pen?: { mode: 'code' | 'pen'; day: string | null; who: string } | null
  /** A paper to print: the leader has not signed it. */
  unsigned?: boolean
  /** How many papers the row stands for: a GC's run, the printed run, a fold. */
  count?: number | null
  /** Of a GC's run, how many the leader has not signed. */
  unsignedCount?: number | null
  /** A hold: the day it ends (YYYY-MM-DD), when it has one. */
  holdUntil?: string | null
  /** An affidavit a fact holds: the gates still closed. */
  missing?: ReadonlyArray<LienAffidavitGateKey>
  /** An affidavit that waits on its notice: where that notice stands. */
  noticeStanding?: LienAffidavitNoticeStanding | null
  /** An affidavit a gate closed on after its approval. */
  approved?: boolean
  /** A filed lien's copies: printed or not. */
  serveStage?: LienServeStage | null
  /** A filed lien's copies are past their day. */
  late?: boolean
  /** A reminder: whole days since the notice went out. */
  daysOut?: number | null
  /** The attorney's letter: the day the plain reminder went (YYYY-MM-DD), when one did. */
  remindedOn?: string | null
  /** They are paying it down: the newest payment and what they promised. */
  paying?: { lastPaidYmd: string; lastAmount: number; promisedYmd: string | null } | null
  /** An envelope that wants a person: who it went to and what the carrier says. */
  mail?: { who: string; words: string } | null
  /** A filed lien past its payment (v2.9163): the day of the last payment, the day a release was asked for in writing, and the day the county recorded the release (each YYYY-MM-DD). */
  paidOn?: string | null
  askedOn?: string | null
  recordedOn?: string | null
}

const YMD = /^\d{4}-\d{2}-\d{2}$/
const dayOf = (ymd: string | null | undefined): string => (ymd && YMD.test(ymd) ? val('day', formatYmdMonthDay(ymd)) : '')
const count = (n: number): string => val('count', String(n))
const usd = (n: number): string => val('amount', `$${Math.round(n).toLocaleString('en-US')}`)
const on = (ymd: string | null | undefined): string => (dayOf(ymd) ? ` on ${dayOf(ymd)}` : '')
/** *, 2 days ago* after the day a paper was sent for approval; '' on the day itself or when the day is not known. */
const ago = (f: Pick<LienRowWhyInput, 'sentOn' | 'waitedDays'>): string => (dayOf(f.sentOn) && f.waitedDays != null && f.waitedDays > 0 ? `, ${val('count', `${f.waitedDays} ${f.waitedDays === 1 ? 'day' : 'days'} ago`)}` : '')
const PAPER: Record<LienNextUpKind, string> = { notice: 'notice', affidavit: 'affidavit', retainage: 'retainage notice', release: 'release', suit: 'lien' }

/** Where the paper stands in `lienActWords.ts`'s own words, for an act this file adds nothing to. */
function standing(f: LienRowWhyInput): string {
  return lienActFor({ paper: f.paper, action: f.action, yours: f.canMove, waitingOn: f.leader, missing: f.missing, noticeStanding: f.noticeStanding })?.why ?? ''
}

const NEXT_DRAFT = 'Draft it and send it for approval.'
const NEXT_OWNER = 'Find the owner of record and it can be drafted.'

/** One or two sentences for a row: why it is on the list, and what happens next. Values are marked with `val`. */
export function lienRowWhy(f: LienRowWhyInput): string {
  const paper = PAPER[f.paper]
  const leader = f.leader?.trim() ? val('name', f.leader.trim()) : 'the leader'
  const months = f.months?.trim() ? val('months', f.months.trim()) : ''
  const due = dayOf(f.dueOn)
  switch (f.action) {
    case 'find_owner':
      if (f.paper === 'notice' && months) return `The notice for ${months} has no owner to mail to. ${NEXT_OWNER}`
      return `The ${paper} has no owner to mail to. ${NEXT_OWNER}`
    case 'draft':
      if (f.paper === 'affidavit') {
        if (f.count && f.count > 1) return `${count(f.count)} affidavits have every fact they need and are not sent for approval. Send them together, or open one to read it first.`
        return 'The affidavit has every fact it needs and is not sent for approval. Open it and send it for approval.'
      }
      if (f.paper === 'retainage') return `Retainage is held on this job and its notice is not drafted. ${NEXT_DRAFT}`
      if (f.owedOnRecord && months) return `A notice is on record, and ${months} still has none. Draft one, or use a link below if that is wrong.`
      if (f.windowClosed) return `A notice is owed${months ? ` for ${months}` : ''} and none is drafted. An earlier window closed with nothing sent.`
      return `A notice is owed${months ? ` for ${months}` : ''} and none is drafted. ${NEXT_DRAFT}`
    case 'draft_late':
      return `Every notice window closed with nothing sent. ${due ? `A late notice can still go until ${due}, the affidavit’s last day.` : 'A late notice can still go while the affidavit can be filed.'}`
    case 'approve':
      if (f.canMove) return `The ${paper} was sent for your approval${on(f.sentOn)}${ago(f)}. The office cannot ${f.paper === 'affidavit' ? 'file' : 'print'} it until you approve.`
      return `The ${paper} was sent to ${leader} for approval${on(f.sentOn)}${ago(f)}. Nothing moves until ${leader} answers.`
    case 'sign':
      return `The ${paper} is approved${f.onWord ? ' on your word' : ''} and not signed. The office cannot print it until you sign.`
    case 'confirm_pen':
      if (!f.pen) return standing(f)
      if (f.pen.mode === 'code') return `The ${paper} was signed with your code${on(f.pen.day)}, on the screen of ${val('name', f.pen.who)}. Say that it was you.`
      return `A pen signature was recorded for you${on(f.pen.day)} by ${val('name', f.pen.who)}. Say that it was you.`
    case 'send':
      if (f.unsigned) return `The ${paper} is approved and not signed. It cannot print until ${leader} signs it.`
      if (f.paper === 'notice' && due && months) return `The notice is approved and signed, ready for the printer. Mail it by ${due} so the work of ${months} keeps its notice.`
      return `The ${paper} is approved and ready for the printer.${due ? ` Mail it by ${due}.` : ''}`
    case 'send_run': {
      const n = f.count ?? 0
      const k = f.unsignedCount ?? 0
      const first = due ? ` The first last day among them is ${due}.` : ''
      if (k > 0) return `${count(n)} notices for this GC are approved, and ${count(k)} still ${k === 1 ? 'waits' : 'wait'} on a signature.${first}`
      return `${count(n)} notices for this GC are approved and ready for the printer.${first}`
    }
    case 'add_tracking':
      return `The ${paper} is printed and has no mail number yet. It counts as mailed once its number is in.`
    case 'record_mailing':
      if (f.count && f.count > 1) return `${count(f.count)} printed notices have no mail numbers, so they do not count as mailed yet. Enter each number, or take the print back.`
      return `The ${paper} is printed and has no mail number yet. It counts as mailed once its number is in.`
    case 'review_hold': {
      const until = dayOf(f.holdUntil)
      return `The ${paper} is on hold${until ? ` until ${until}` : ''}. ${due ? `Its last day is still ${due}.` : 'Review the hold to let it go on.'}`
    }
    case 'fix_property': {
      if (f.missing?.includes('public_owner')) return 'The owner of record is a public body, so no lien attaches. Ask the attorney about the bond.'
      const why = standing(f)
      return f.approved ? `${firstSentence(why)} The approval stands.` : why
    }
    case 'send_notice': {
      // Where the notice stands, then the notice's own next step: the affidavit moves once that is done.
      const waits = `The ${f.approved ? 'approved affidavit' : 'affidavit'} waits on its notice, which`
      switch (f.noticeStanding) {
        case 'approved':
          return `${waits} is approved and not mailed yet. Print and mail the notice first.`
        case 'printed':
          return `${waits} is printed and has no mail number yet. Enter the notice’s mail number first.`
        case 'awaiting':
          return `${waits} ${leader} has not approved yet. Nothing moves until ${leader} answers.`
        case 'to_send':
          return `${waits} is not sent for approval yet. Draft the notice and send it for approval first.`
        case 'held':
          return `${waits} is on hold. Review the notice’s hold first.`
        case 'needs_owner':
          return `${waits} has no owner to mail to. Find the owner of record first.`
        case 'unrecorded':
          return `${waits} is marked sent with no mailing on record. Record the notice’s mailing first.`
        default:
          return standing({ ...f, noticeStanding: null })
      }
    }
    case 'file_affidavit':
      if (f.count && f.count > 1) return `${count(f.count)} affidavits are approved and ready to file as one stack. ${due ? `The first lien day among them is ${due}.` : 'They go to a notary, then to the county clerk.'}`
      return 'The affidavit is approved and ready to file. It goes to a notary, then to the county clerk.'
    case 'record_service':
      if (f.count && f.count > 1) return `${count(f.count)} filed liens each owe a copy to the owner and the GC.${due ? ` The first is due ${due}.` : ''}`
      if (f.serveStage === 'record') {
        if (f.late && due) return `The filed lien’s copies were due ${due} and have no mail numbers. Mail them and enter the numbers today.`
        return `The filed lien’s copies are printed and have no mail numbers yet.${due ? ` Enter them by ${due}.` : ''}`
      }
      if (f.late && due) return `The lien is filed, and its copies were due ${due}. Print and mail them today.`
      return `The lien is filed with the county. The owner and the GC are each owed a copy${due ? ` by ${due}` : ''}.`
    case 'record_retainage': {
      const shown = (f.evidence ?? []).map((e) => e.trim()).filter(Boolean)
      if (shown.length === 0) return standing(f)
      // What the job shows, in the records' own words, then what follows from it.
      return `The job shows ${shown.map((e) => val('fact', e)).join(' and ')}. None is recorded, so no retainage clock runs.`
    }
    case 'make_release': {
      const paid = `The lien was paid${on(f.paidOn)}.`
      if (!due) return `${paid} The release is owed.`
      const asked = `They asked for the release in writing${on(f.askedOn)}`
      if (f.late) return `${asked}, and it was due ${due}. Make it today.`
      return `${paid} ${asked}, so it is due ${due}.`
    }
    case 'mail_release_copy':
      return `The county recorded the release${on(f.recordedOn)}. The stamped copy has not gone out.`
    case 'await_bank': {
      const waits = `The lien was paid${on(f.paidOn)}, and the bank has not cleared the money.`
      if (due) return `${waits} The release they asked for in writing is due ${due}.`
      return `${waits} The release waits on the bank.`
    }
    case 'call_counsel':
      // The mock-up's own words (punch list #472): the day, then what has not happened.
      return due ? `The last day to file suit is ${due}. Counsel has not been called.` : 'The last day to file suit is near. Counsel has not been called.'
    case 'note_missed':
      return 'A notice window closed with nothing sent and nothing on record. A notice can no longer cover that month.'
    case 'mail_needs_you':
      if (f.mail) return `The envelope to the ${f.mail.who.trim().toLowerCase()} reads ${val('fact', f.mail.words.trim())}. See what came back and choose what happens next.`
      return 'An envelope for this notice came back or was not claimed. See what came back and choose what happens next.'
    case 'courtesy': {
      const n = f.daysOut ?? 0
      const out = n > 0 ? `The notice went out ${count(n)} ${n === 1 ? 'day' : 'days'} ago and nothing has come in.` : 'The notice went out and nothing has come in.'
      return `${out} A plain reminder by email and text is next.`
    }
    case 'letter_two':
      if (dayOf(f.remindedOn)) return `A reminder went out on ${dayOf(f.remindedOn)} and nothing came in. The attorney’s letter is next.`
      return 'The notice went out and nothing came in. The attorney’s letter is next.'
    case 'promise': {
      const p = f.paying
      if (!p) return 'They are paying it down, so the reminders are paused. Ask what they promised for the rest.'
      const paid = `They paid ${usd(p.lastAmount)}${on(p.lastPaidYmd)}`
      if (dayOf(p.promisedYmd)) return `${paid} and promised the rest by ${dayOf(p.promisedYmd)}. The reminders are paused until then.`
      return `${paid}, so the reminders are paused. Ask what they promised for the rest.`
    }
  }
}

function firstSentence(text: string): string {
  return text.split(/(?<=\.)\s+/)[0] ?? text
}
