/**
 * Why a paper that holds blanks cannot be sent yet, in words that name each empty blank and its door (punch list
 * #457, step 2e). Pure: no React, no supabase.
 *
 * A plain paper's blanks are filled when a signer reads it (`plainPaperBlanks.ts`). A blank with no value would leave
 * the signer's page with nothing to offer, so the send stops first and says which blank is empty and where a person
 * sets it. A blank the site fills is set on the site's own block, **Secrecy on this site**. A blank the signer fills
 * is typed in the send window. A blank the company fills is set on Settings → Company by the owner or a dev. One
 * blank has no source yet, and the hold says so plainly.
 *
 * This file is the app's alone. The blanks' kernel is copied to the edge functions byte for byte, so words kept there
 * would owe three deploys on the signing road each time one changed. These can change with no deploy.
 */
import { SITE_PRINT_BOX_LABEL } from '../addresses/paperSite'
import { SITE_DETAIL_WORDS } from '../addresses/siteDetails'
import { SITE_SECRECY_WORDS } from '../addresses/siteSecrecy'
import { COMPANY_PAPER_CARD } from './companyPaperValues'
import type { PlainBlank } from './plainPaperBlanks'

/** The send window's two boxes that name who signs, as the window labels them. A test holds them to the window. */
export const SEND_WINDOW_SIGNER_BOXES = { name: 'Signer name', title: 'Title' } as const

export const BLANK_HOLD_WORDS = {
  lead: 'This paper is not sent yet.',
  /** `The code name has no value.` */
  empty: (label: string): string => `${label} has no value.`,
  /** A blank the site fills, when the paper names a site. */
  onSite: (line: string): string => `Set ${line} under ${SITE_SECRECY_WORDS.heading}.`,
  /** A blank the site fills, when the paper names none. */
  noSite: 'This paper names no site. Name its site first.',
  printAddress: `Tick ${SITE_PRINT_BOX_LABEL}.`,
  /** The paper's site is a development, or a site asked for it: no address prints, and no box offers one. */
  noAddress: 'This paper’s site prints no address. Take the blank out of the paper to send it.',
  typeIt: (box: string): string => `Type ${box} in this window.`,
  /** A blank the signer fills, on a road with no box for it (finding 707). */
  noBox: 'Nothing here sets it. Take the blank out of the paper to send it from here.',
  /** A blank the site fills, on a road whose papers name no site (finding 707). */
  noSiteHere: 'This paper names no site, and nothing here names one. Take the blank out of the paper to send it from here.',
  /** A blank the company's own settings fill. Only the owner or a dev sets one, so the door promises nobody a press. */
  onCompany: `The owner or a dev sets it on Settings, Company, under ${COMPANY_PAPER_CARD.title}.`,
  /** A blank nothing fills yet. */
  noSource: 'Nothing fills this blank yet. Take the blank out of the paper to send it.',
} as const

/**
 * What a road offers the sender for a blank (finding 707). The send windows have a box for who signs and a pick for
 * the site. A road that sends by itself may have neither, and its hold must not point at a box that is not there.
 * `null` for a box says the road has none.
 */
export interface BlankHoldRoad {
  signerBoxes: { name: string | null; title: string | null }
  /** False on a road whose papers never name a site: a company's own papers. */
  namesSite: boolean
  /** True where the sender can tick the box that prints the site's address. */
  addressBox: boolean
  /** What a road with no box for who signs says in place of `noBox`, where another screen has the box. */
  noBoxWords?: string
}

/** The send windows: **Send a paper**, **Send to…**, the link and the code presses. */
export const SEND_WINDOW_ROAD: BlankHoldRoad = { signerBoxes: SEND_WINDOW_SIGNER_BOXES, namesSite: true, addressBox: true }

/** People → Contracts, a trade company’s papers, **Send for signature** (`SubCompanyPaperWindow`). A test holds the boxes to the window. */
export const COMPANY_PAPER_WINDOW_ROAD: BlankHoldRoad = { signerBoxes: { name: 'Their name', title: 'Title' }, namesSite: false, addressBox: false }

/** GC mode, a trade partner's Documents tab: the master agreement and the W-9 go to the company's people, and no box names a signer. */
export const GC_PAPER_ROAD: BlankHoldRoad = { signerBoxes: { name: null, title: null }, namesSite: false, addressBox: false }

/**
 * The signing link's window (finding 707): it sends nothing, so it has no box. Who signs is typed where the paper is
 * sent, and a new send makes a new link.
 */
export const LINK_WINDOW_ROAD: BlankHoldRoad = { signerBoxes: { name: null, title: null }, namesSite: true, addressBox: false, noBoxWords: 'Send the paper again and type it in the send window.' }

/** A job's Documents tab, the links copied for a person who owes its papers: the paper's site asked for it, and no box names a title. */
export const JOB_PAPER_LINK_ROAD: BlankHoldRoad = { signerBoxes: { name: null, title: null }, namesSite: true, addressBox: false }

/** What the hold knows of the paper beside its empty blanks. */
export interface BlankHoldFacts {
  /** True when the paper names a site, by address or as a development, or was asked for by a site. */
  siteNamed: boolean
  /** True when that site is an address, the one kind whose address can print: the send window then has the box. */
  addressCanPrint: boolean
  /** The road the send is on. Left out, the send windows. */
  road?: BlankHoldRoad
}

/** Where a person sets one empty blank, as one sentence. */
export function blankDoor(blank: PlainBlank, facts: BlankHoldFacts): string {
  const road = facts.road ?? SEND_WINDOW_ROAD
  const noSite = road.namesSite ? BLANK_HOLD_WORDS.noSite : BLANK_HOLD_WORDS.noSiteHere
  const typed = (box: string | null): string => (box ? BLANK_HOLD_WORDS.typeIt(box) : (road.noBoxWords ?? BLANK_HOLD_WORDS.noBox))
  switch (blank.key) {
    case 'code_name':
      return facts.siteNamed ? BLANK_HOLD_WORDS.onSite(SITE_DETAIL_WORDS.labels.codeName) : noSite
    case 'site_contact_name':
      return facts.siteNamed ? BLANK_HOLD_WORDS.onSite(SITE_DETAIL_WORDS.labels.contactName) : noSite
    case 'site_contact_phone':
      return facts.siteNamed ? BLANK_HOLD_WORDS.onSite(SITE_DETAIL_WORDS.labels.contactPhone) : noSite
    case 'site_address':
      // The box that prints an address is the send windows' own: another road has none to tick.
      return !facts.siteNamed ? noSite : facts.addressCanPrint && road.addressBox ? BLANK_HOLD_WORDS.printAddress : BLANK_HOLD_WORDS.noAddress
    case 'signer_name':
      return typed(road.signerBoxes.name)
    case 'signer_title':
      return typed(road.signerBoxes.title)
    case 'company_name':
    case 'outside_paper_goes_to':
      return BLANK_HOLD_WORDS.onCompany
    default:
      return BLANK_HOLD_WORDS.noSource
  }
}

/** One empty blank as the hold names it: the blank, and the sentence that says where it is set. */
export interface BlankHoldLine {
  blank: PlainBlank
  door: string
}

export function blankHoldLines(missing: ReadonlyArray<PlainBlank>, facts: BlankHoldFacts): BlankHoldLine[] {
  return missing.map((blank) => ({ blank, door: blankDoor(blank, facts) }))
}

/**
 * Which blanks are empty and where each is set, as one run of sentences, or null when none is. Each empty blank is
 * named, then its door. A door two blanks share is said once, after the last of them. It leads with nothing, so a
 * screen that is not a send can say it under its own first sentence (the signing link's window, finding 707).
 */
export function blankHoldReasons(missing: ReadonlyArray<PlainBlank>, facts: BlankHoldFacts): string | null {
  const lines = blankHoldLines(missing, facts)
  if (lines.length === 0) return null
  const out: string[] = []
  lines.forEach((line, i) => {
    out.push(BLANK_HOLD_WORDS.empty(line.blank.label))
    const sharedLater = lines.slice(i + 1).some((later) => later.door === line.door)
    if (!sharedLater) out.push(line.door)
  })
  return out.join(' ')
}

/** The hold as one run of sentences, for a window that shows its reason on one line, or null when no blank is empty. */
export function blankSendHoldWords(missing: ReadonlyArray<PlainBlank>, facts: BlankHoldFacts): string | null {
  const reasons = blankHoldReasons(missing, facts)
  return reasons ? `${BLANK_HOLD_WORDS.lead} ${reasons}` : null
}
