/**
 * Why a paper that holds blanks cannot be sent yet, in words that name each empty blank and its door (punch list
 * #457, step 2e). Pure: no React, no supabase.
 *
 * A plain paper's blanks are filled when a signer reads it (`plainPaperBlanks.ts`). A blank with no value would leave
 * the signer's page with nothing to offer, so the send stops first and says which blank is empty and where a person
 * sets it. A blank the site fills is set on the site's own block, **Secrecy on this site**. A blank the signer fills
 * is typed in the send window. Two blanks have no source yet, and the hold says so plainly.
 *
 * This file is the app's alone. The blanks' kernel is copied to the edge functions byte for byte, so words kept there
 * would owe three deploys on the signing road each time one changed. These can change with no deploy.
 */
import { SITE_PRINT_BOX_LABEL } from '../addresses/paperSite'
import { SITE_DETAIL_WORDS } from '../addresses/siteDetails'
import { SITE_SECRECY_WORDS } from '../addresses/siteSecrecy'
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
  /** A blank nothing fills yet. */
  noSource: 'Nothing fills this blank yet. Take the blank out of the paper to send it.',
} as const

/** What the hold knows of the paper beside its empty blanks. */
export interface BlankHoldFacts {
  /** True when the paper names a site, by address or as a development, or was asked for by a site. */
  siteNamed: boolean
  /** True when that site is an address, the one kind whose address can print: the send window then has the box. */
  addressCanPrint: boolean
}

/** Where a person sets one empty blank, as one sentence. */
export function blankDoor(blank: PlainBlank, facts: BlankHoldFacts): string {
  switch (blank.key) {
    case 'code_name':
      return facts.siteNamed ? BLANK_HOLD_WORDS.onSite(SITE_DETAIL_WORDS.labels.codeName) : BLANK_HOLD_WORDS.noSite
    case 'site_contact_name':
      return facts.siteNamed ? BLANK_HOLD_WORDS.onSite(SITE_DETAIL_WORDS.labels.contactName) : BLANK_HOLD_WORDS.noSite
    case 'site_contact_phone':
      return facts.siteNamed ? BLANK_HOLD_WORDS.onSite(SITE_DETAIL_WORDS.labels.contactPhone) : BLANK_HOLD_WORDS.noSite
    case 'site_address':
      return !facts.siteNamed ? BLANK_HOLD_WORDS.noSite : facts.addressCanPrint ? BLANK_HOLD_WORDS.printAddress : BLANK_HOLD_WORDS.noAddress
    case 'signer_name':
      return BLANK_HOLD_WORDS.typeIt(SEND_WINDOW_SIGNER_BOXES.name)
    case 'signer_title':
      return BLANK_HOLD_WORDS.typeIt(SEND_WINDOW_SIGNER_BOXES.title)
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
 * The hold as one run of sentences, for a window that shows its reason on one line, or null when no blank is empty.
 * Each empty blank is named, then its door. A door two blanks share is said once, after the last of them.
 */
export function blankSendHoldWords(missing: ReadonlyArray<PlainBlank>, facts: BlankHoldFacts): string | null {
  const lines = blankHoldLines(missing, facts)
  if (lines.length === 0) return null
  const out: string[] = [BLANK_HOLD_WORDS.lead]
  lines.forEach((line, i) => {
    out.push(BLANK_HOLD_WORDS.empty(line.blank.label))
    const sharedLater = lines.slice(i + 1).some((later) => later.door === line.door)
    if (!sharedLater) out.push(line.door)
  })
  return out.join(' ')
}
