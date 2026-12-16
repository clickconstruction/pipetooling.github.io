import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { BLANK_HOLD_WORDS, COMPANY_PAPER_WINDOW_ROAD, GC_PAPER_ROAD, JOB_PAPER_LINK_ROAD, LINK_WINDOW_ROAD, SEND_WINDOW_ROAD, SEND_WINDOW_SIGNER_BOXES, blankDoor, blankHoldLines, blankHoldReasons, blankSendHoldWords } from './blankSendHold'
import { COMPANY_PAPER_CARD } from './companyPaperValues'
import { PLAIN_BLANKS, plainBlank, type PlainBlank } from './plainPaperBlanks'

const here = dirname(fileURLToPath(import.meta.url))
const blank = (key: string): PlainBlank => plainBlank(key)!
const AT_ADDRESS = { siteNamed: true, addressCanPrint: true }
const AT_DEVELOPMENT = { siteNamed: true, addressCanPrint: false }
const NO_SITE = { siteNamed: false, addressCanPrint: false }

/** Finding 707: a road that sends by itself says its own doors, and never points at a box it does not have. */
describe('the door of an empty blank on a road that is not a send window', () => {
  it('reads the send windows’ doors when no road is named', () => {
    for (const b of PLAIN_BLANKS) expect(blankDoor(b, { ...AT_ADDRESS, road: SEND_WINDOW_ROAD })).toBe(blankDoor(b, AT_ADDRESS))
  })

  it('names the box of the People window that sends a company’s paper, by its own label', () => {
    expect(blankDoor(blank('signer_title'), { ...NO_SITE, road: COMPANY_PAPER_WINDOW_ROAD })).toBe('Type Title in this window.')
    expect(blankDoor(blank('signer_name'), { ...NO_SITE, road: COMPANY_PAPER_WINDOW_ROAD })).toBe('Type Their name in this window.')
    const window = readFileSync(resolve(here, '../../components/people/SubCompanyPaperWindow.tsx'), 'utf8')
    expect(window).toContain(`>${COMPANY_PAPER_WINDOW_ROAD.signerBoxes.name}<`)
    expect(window).toContain(`>${COMPANY_PAPER_WINDOW_ROAD.signerBoxes.title}<`)
  })

  it('says nothing here sets who signs where the road has no box for it', () => {
    for (const road of [GC_PAPER_ROAD, JOB_PAPER_LINK_ROAD]) {
      expect(blankDoor(blank('signer_name'), { ...NO_SITE, road })).toBe(BLANK_HOLD_WORDS.noBox)
      expect(blankDoor(blank('signer_title'), { ...NO_SITE, road })).toBe(BLANK_HOLD_WORDS.noBox)
    }
  })

  it('never asks for a site on a road whose papers name none', () => {
    for (const road of [COMPANY_PAPER_WINDOW_ROAD, GC_PAPER_ROAD]) {
      for (const key of ['code_name', 'site_contact_name', 'site_contact_phone', 'site_address']) expect(blankDoor(blank(key), { ...NO_SITE, road })).toBe(BLANK_HOLD_WORDS.noSiteHere)
    }
  })

  it('sends a job’s paper to its site’s own block, and offers no box to print an address', () => {
    expect(blankDoor(blank('code_name'), { ...AT_DEVELOPMENT, road: JOB_PAPER_LINK_ROAD })).toBe('Set Code name under Secrecy on this site.')
    expect(blankDoor(blank('site_address'), { ...AT_ADDRESS, road: JOB_PAPER_LINK_ROAD })).toBe(BLANK_HOLD_WORDS.noAddress)
  })

  it('keeps every new door in plain words', () => {
    for (const words of [BLANK_HOLD_WORDS.noBox, BLANK_HOLD_WORDS.noSiteHere, LINK_WINDOW_ROAD.noBoxWords ?? '']) expect(plainWordsFailures(words)).toEqual([])
  })

  it('the signing link’s window sends who signs back to the send window, and a site’s blank to the site', () => {
    expect(blankDoor(blank('signer_title'), { ...AT_ADDRESS, road: LINK_WINDOW_ROAD })).toBe('Send the paper again and type it in the send window.')
    expect(blankDoor(blank('code_name'), { ...AT_ADDRESS, road: LINK_WINDOW_ROAD })).toBe('Set Code name under Secrecy on this site.')
  })

  it('says the reasons alone, with no lead, for a screen that is not a send', () => {
    expect(blankHoldReasons([blank('code_name')], AT_ADDRESS)).toBe('The code name has no value. Set Code name under Secrecy on this site.')
    expect(blankHoldReasons([], AT_ADDRESS)).toBeNull()
    // The send's own words are the lead and then the same reasons.
    expect(blankSendHoldWords([blank('code_name')], AT_ADDRESS)).toBe(`${BLANK_HOLD_WORDS.lead} ${blankHoldReasons([blank('code_name')], AT_ADDRESS)}`)
  })
})

/** Punch list #457, step 2e: a send is held for a blank with no value, named with its door. */
describe('the door of an empty blank', () => {
  it('sends a blank the site fills to the site’s own block, by the line’s exact name', () => {
    expect(blankDoor(blank('code_name'), AT_ADDRESS)).toBe('Set Code name under Secrecy on this site.')
    expect(blankDoor(blank('site_contact_name'), AT_DEVELOPMENT)).toBe('Set Site contact under Secrecy on this site.')
    expect(blankDoor(blank('site_contact_phone'), AT_ADDRESS)).toBe('Set Contact’s phone under Secrecy on this site.')
  })

  it('asks for the site first when the paper names none', () => {
    for (const key of ['code_name', 'site_contact_name', 'site_contact_phone', 'site_address']) expect(blankDoor(blank(key), NO_SITE)).toBe(BLANK_HOLD_WORDS.noSite)
  })

  it('sends the site’s address to its box, and says so when the site prints none', () => {
    expect(blankDoor(blank('site_address'), AT_ADDRESS)).toBe('Tick Print the site’s address on the paper.')
    expect(blankDoor(blank('site_address'), AT_DEVELOPMENT)).toBe(BLANK_HOLD_WORDS.noAddress)
  })

  it('sends a blank the signer fills to the send window’s own boxes', () => {
    expect(blankDoor(blank('signer_name'), NO_SITE)).toBe('Type Signer name in this window.')
    expect(blankDoor(blank('signer_title'), NO_SITE)).toBe('Type Title in this window.')
    // The window's own labels, read from its file: a renamed box fails here.
    const window = readFileSync(resolve(here, '../../components/contracts/ContractSendWindow.tsx'), 'utf8')
    expect(window).toContain(`>${SEND_WINDOW_SIGNER_BOXES.name}<`)
    expect(window).toContain(`>${SEND_WINDOW_SIGNER_BOXES.title} (optional)<`)
  })

  it('sends the company’s two blanks to Settings, Company, by the card’s own name, and promises nobody a press', () => {
    expect(blankDoor(blank('company_name'), AT_ADDRESS)).toBe('The owner or a dev sets it on Settings, Company, under The company on our secrecy papers.')
    expect(blankDoor(blank('outside_paper_goes_to'), NO_SITE)).toBe(BLANK_HOLD_WORDS.onCompany)
    expect(BLANK_HOLD_WORDS.onCompany).toContain(COMPANY_PAPER_CARD.title)
    // The same on every road: the value is the company's, whoever sends.
    for (const road of [COMPANY_PAPER_WINDOW_ROAD, GC_PAPER_ROAD, JOB_PAPER_LINK_ROAD]) expect(blankDoor(blank('company_name'), { ...NO_SITE, road })).toBe(BLANK_HOLD_WORDS.onCompany)
  })

  it('says plainly that nothing fills the one blank with no source yet', () => {
    expect(blankDoor(blank('base_signed_on'), AT_ADDRESS)).toBe(BLANK_HOLD_WORDS.noSource)
  })
})

describe('the hold a send window shows', () => {
  it('is nothing when no blank is empty', () => {
    expect(blankSendHoldWords([], AT_ADDRESS)).toBeNull()
    expect(blankHoldLines([], AT_ADDRESS)).toEqual([])
  })

  it('names each empty blank, then its door', () => {
    expect(blankSendHoldWords([blank('code_name'), blank('signer_title')], AT_ADDRESS)).toBe(
      'This paper is not sent yet. The code name has no value. Set Code name under Secrecy on this site. The signer’s title has no value. Type Title in this window.',
    )
  })

  it('says a door two blanks share once, after the last of them', () => {
    expect(blankSendHoldWords([blank('code_name'), blank('site_contact_name')], NO_SITE)).toBe(
      'This paper is not sent yet. The code name has no value. The site contact’s name has no value. This paper names no site. Name its site first.',
    )
    // The company's two share one door, on Settings → Company.
    expect(blankSendHoldWords([blank('company_name'), blank('outside_paper_goes_to')], AT_ADDRESS)).toBe(
      'This paper is not sent yet. Our company’s name has no value. Who an outside paper goes to has no value. The owner or a dev sets it on Settings, Company, under The company on our secrecy papers.',
    )
    expect(blankSendHoldWords([blank('base_signed_on')], AT_ADDRESS)).toBe('This paper is not sent yet. The day the base was signed has no value. Nothing fills this blank yet. Take the blank out of the paper to send it.')
  })

  it('reads as plain words for every blank, wherever the paper stands', () => {
    for (const facts of [AT_ADDRESS, AT_DEVELOPMENT, NO_SITE]) {
      for (const b of PLAIN_BLANKS) expect(plainWordsFailures(blankSendHoldWords([b], facts) ?? '')).toEqual([])
      expect(plainWordsFailures(blankSendHoldWords(PLAIN_BLANKS, facts) ?? '')).toEqual([])
    }
  })
})
