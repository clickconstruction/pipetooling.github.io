import { HOMESTEAD_QUESTION_DOOR } from '../customers/homesteadAnswer'
import { val } from '../valuesInPlace'
import { lienAffidavitNoticeWaits, lienAffidavitNoticeWords, type LienAffidavitNoticeStanding } from './lienAffidavitNoticeStanding'
import { lienDayValues } from './lienDayValues'

/**
 * The affidavit pane's gate rows as presses (v2.7313). Pure.
 *
 * Until v2.7313 only a gate that failed had a door, so a checked fact that was wrong was a dead end: the owner, reading
 * JP372 on 2026-11-15, asked to open any row and edit what it reads. Every gate already has a home in the app — the
 * property record at the owner, the legal description or the homestead question (`onFixProperty`), the GC's customer
 * record (`onFixContractor`), Monthly notices on the job (`onShowNotices`) — so the whole row becomes the press and
 * opens that home at the right line. A failed gate keeps its named door, which says what fixing it takes; a passed one
 * shows the fact it holds and ends in a quiet *Change ›* (*See it ›* for the notice, which is read on its own tab, not
 * edited here). Nothing edits in place: the records stay the writers and the desk the reader.
 *
 * Values in place (punch list #399, the gate rows): `factValues` is the row's fact with each value marked, so the
 * pane draws the owner, the county, the legal description, the GC, its address and the notice's day apart from the
 * label. `plainSentence(factValues)` is `fact`, word for word, and `fact` stays for a place that wants plain words.
 */

export type LienGateDoor = 'property_owner' | 'property_legal' | 'property_homestead' | 'contractor' | 'notices'

export type LienGateRowFacts = {
  isSub: boolean
  ownerName?: string | null
  county?: string | null
  legalDescription?: string | null
  gcName?: string | null
  gcAddress?: string | null
  /** The last notice to the owner on record, as words: `sent Sep 22`. */
  noticeSentWords?: string | null
  /** Where the job's notice stands while the gate is closed (`lienAffidavitNoticeStanding.ts`); absent, the row keeps *Send the notice first ›*. */
  noticeStanding?: LienAffidavitNoticeStanding | null
  /** The job's leader by name, for a notice that waits on him. */
  leaderName?: string | null
}

/** Which homes the page wired: without `property` the owner and legal doors open Edit Job, as before; without `contractor` the GC row is words alone. */
export type LienGateRowDoors = { property: boolean; contractor: boolean }

export type LienGateRow = {
  /** The fact the row holds, after the label: the owner's name, the county and legal description, the GC and its address, the notice's day. '' when none. */
  fact: string
  /** `fact` with each value marked by `val`, for `ValueSentence`. '' when `fact` is ''. */
  factValues: string
  door: LienGateDoor | null
  /** The words at the row's end: the failed gate's named door, or *Change ›* / *See it ›* on a passed one. '' with no door. */
  doorWords: string
  /** The press's tooltip: where the row opens. '' with no door. */
  title: string
}

const LEGAL_MAX = 48

const shortLegal = (legal: string | null | undefined): string => {
  const s = (legal ?? '').trim().replace(/\s+/g, ' ')
  return s.length > LEGAL_MAX ? `${s.slice(0, LEGAL_MAX - 1).trimEnd()}…` : s
}

const join = (parts: ReadonlyArray<string | null | undefined>): string => parts.map((p) => (p ?? '').trim()).filter(Boolean).join(' · ')

/** What a marked value on a gate row is. */
export type LienGateValueKind = 'owner' | 'county' | 'legal' | 'gc' | 'address'

/** A row's fact and its marked form from the same pieces, so the two cannot part. */
const factOf = (parts: ReadonlyArray<readonly [LienGateValueKind, string | null | undefined]>): Pick<LienGateRow, 'fact' | 'factValues'> => {
  const kept = parts.map(([kind, text]) => [kind, (text ?? '').trim()] as const).filter(([, text]) => text)
  return { fact: kept.map(([, text]) => text).join(' · '), factValues: kept.map(([kind, text]) => val(kind, text)).join(' · ') }
}
/** A fact a kernel wrote as words: the days in it are marked, the words are untouched. */
const wordsOf = (words: string | null | undefined): Pick<LienGateRow, 'fact' | 'factValues'> => {
  const fact = join([words])
  return { fact, factValues: lienDayValues(fact) }
}

export function lienGateRow(gate: { key: string; ok: boolean }, facts: LienGateRowFacts, doors: LienGateRowDoors): LienGateRow {
  const none: LienGateRow = { fact: '', factValues: '', door: null, doorWords: '', title: '' }
  const recordWords = gate.ok ? 'Change ›' : doors.property ? 'Fill in the record ›' : 'Property record ›'
  switch (gate.key) {
    case 'owner':
      return { ...factOf([['owner', facts.ownerName]]), door: 'property_owner', doorWords: recordWords, title: 'Opens the property record at the owner of record' }
    case 'public_owner':
      return { ...factOf([['owner', facts.ownerName]]), door: 'property_owner', doorWords: 'Property record ›', title: 'Opens the property record at the owner of record' }
    case 'legal':
      return { ...factOf([['county', facts.county], ['legal', shortLegal(facts.legalDescription)]]), door: 'property_legal', doorWords: recordWords, title: 'Opens the property record at the county and legal description' }
    case 'contractor':
      if (!facts.isSub || !doors.contractor) return none
      return { ...factOf([['gc', facts.gcName], ['address', facts.gcAddress]]), door: 'contractor', doorWords: gate.ok ? 'Change ›' : 'Add the address ›', title: 'Opens the general contractor’s customer record, where its address is typed' }
    case 'notice':
      if (!facts.isSub) return none
      if (gate.ok) return { ...wordsOf(facts.noticeSentWords), door: 'notices', doorWords: 'See it ›', title: 'Opens Monthly notices on this job' }
      // Closed: where the notice stands, so a notice already approved is not asked for again.
      if (lienAffidavitNoticeWaits(facts.noticeStanding)) {
        const words = lienAffidavitNoticeWords(facts.noticeStanding, { leader: facts.leaderName })
        return { fact: words.fact, factValues: lienDayValues(words.fact), door: 'notices', doorWords: words.door, title: 'Opens Monthly notices on this job' }
      }
      return { ...none, door: 'notices', doorWords: 'Send the notice first ›', title: 'Opens Monthly notices on this job' }
    case 'homestead_answer':
      return { ...none, door: 'property_homestead', doorWords: HOMESTEAD_QUESTION_DOOR, title: 'Opens the property record at the homestead question' }
    case 'homestead':
      return { ...none, door: 'property_homestead', doorWords: gate.ok ? 'Change ›' : 'Property record ›', title: 'Opens the property record at the homestead question' }
    default:
      return none
  }
}
