/**
 * Agreements: a link to one site's papers that someone can send (punch list #439, the owner's nine picks of
 * 2026-12-07, drawn in `to-dos/site-nda-for-vendors/link-mockup.html`). The link carries an id made by chance
 * and never the site's address. The database keeps the id (`site_links`) and answers what an id opens for the
 * reader (`site_link_open`). This file reads that answer, builds the link and holds the words. No React, no
 * Supabase.
 *
 * What it keeps to:
 *   - The link is the page, the tab and the id. Nothing of the site is in it.
 *   - Whatever the address bar holds is asked of the database as it is. The database decides, so a login
 *     without the tab reads one answer for every id.
 *   - An answer this file cannot read is an id that names no site. It never opens a site on a guess.
 */
import { AGREEMENTS_SITE_KEYS_MAX, type AgreementsSitePick } from './agreementsLedger'
import { SITE_LINK_PARAM, SITE_LINK_SIGN_IN_WORDS } from './siteLinkAddress'

export { SITE_LINK_PARAM, addressIsASiteLink, searchAsksASiteLink, siteLinkRefusedHere } from './siteLinkAddress'

/** The longest value the page asks the database about. An id is twelve characters. */
export const SITE_LINK_ASK_MAX = 64

/** What the page's address asks for, as it is asked of the database. Null when it asks for no site. */
export function siteLinkAsked(raw: string | null | undefined): string | null {
  const id = (raw ?? '').trim()
  return id === '' ? null : id.slice(0, SITE_LINK_ASK_MAX)
}

/** The link someone can send: the app's own address, the page, the tab and the id. */
export function siteLinkUrl(origin: string, id: string): string {
  return `${origin.replace(/\/+$/, '')}/documents?tab=agreements&${SITE_LINK_PARAM}=${encodeURIComponent(id)}`
}

/** What an id opens for the reader, as `site_link_open` answers it. */
export type SiteLinkAnswer =
  | { state: 'open'; pick: AgreementsSitePick; secret: boolean }
  /** Secrecy is on for the site and the reader holds no signed copy of its paper. Nothing of the site is known here. */
  | { state: 'owes_paper' }
  /** The reader has the tab and the id names no site. */
  | { state: 'none' }
  /** The reader has no Agreements tab. The same for every id, real or not. */
  | { state: 'not_yours' }

/** The database's answer as the page holds it. Anything that is not a whole answer reads as an id that names no site. */
export function siteLinkAnswer(raw: unknown): SiteLinkAnswer {
  if (!raw || typeof raw !== 'object') return { state: 'none' }
  const o = raw as { state?: unknown; address?: unknown; keys?: unknown; development?: unknown; secret?: unknown }
  if (o.state === 'not_yours' || o.state === 'owes_paper') return { state: o.state }
  if (o.state !== 'open') return { state: 'none' }
  if (typeof o.address !== 'string' || !o.address.trim()) return { state: 'none' }
  if (!Array.isArray(o.keys)) return { state: 'none' }
  const keys = [...new Set(o.keys.filter((k): k is string => typeof k === 'string' && k !== ''))].slice(0, AGREEMENTS_SITE_KEYS_MAX)
  if (keys.length === 0) return { state: 'none' }
  const d = o.development as { id?: unknown; name?: unknown } | null | undefined
  const development = d && typeof d === 'object' && typeof d.id === 'string' && typeof d.name === 'string' ? { id: d.id, name: d.name } : null
  return { state: 'open', pick: { address: o.address, keys, development }, secret: o.secret === true }
}

/** The words of the press, of the line after it, and of each reader's screen. */
export const SITE_LINK_WORDS = {
  press: 'Copy a link',
  /** After the press. The words stay until the site is cleared or another press is made. */
  copied: 'Link copied. It holds no address and no name. It opens only for someone signed in who may read this site.',
  /** After the press on a site under a secrecy paper: the link is safe, the words typed around it may not be. */
  copiedSecret:
    'Link copied. This site is under a secrecy paper. The link holds no address and no name. It opens only for someone signed in who has signed this site’s paper. Send nothing else about the site with it.',
  /** The browser refused the clipboard: the link is drawn in a box to select. */
  shown: 'The browser would not copy the link. Select it below. It holds no address and no name.',
  shownSecret: 'The browser would not copy the link. Select it below. It holds no address and no name. Send nothing else about the site with it.',
  /** The chip on the site's line while a secrecy paper is on for the site. */
  secretChip: 'Secrecy on this site',
  /** The press while the link is being made. */
  making: 'Making the link…',
  /** The link was not made, and the database gave no reason of its own. */
  notMade: 'The link was not made.',
  /** A reader with the tab, and the id names no site. */
  none: 'This link names no site. It may have been cut short in the message. Ask whoever sent it to copy it again.',
  /** A reader without the tab. The same words for every id. */
  notYours: {
    title: 'This link is not for your login',
    body: 'It opens a list of papers that your login may not read. Nothing was opened.',
    tail: 'Ask the office if you need it.',
    press: 'Go to my day',
  },
  /** A reader with the tab who still owes the site's paper. */
  owes: {
    title: 'This link waits on a paper of yours',
    body: 'It opens a list that asks for a signed paper first. Your paper is ready to read and sign.',
    tail: 'The link opens once you have signed.',
    press: 'Open my paper',
  },
  /** On the sign-in page, for a reader who is not signed in. */
  signIn: SITE_LINK_SIGN_IN_WORDS,
} as const

/** The line after the press: copied, or shown in a box when the browser refused the clipboard. */
export function siteLinkCopiedWords(copied: boolean, secret: boolean): string {
  if (copied) return secret ? SITE_LINK_WORDS.copiedSecret : SITE_LINK_WORDS.copied
  return secret ? SITE_LINK_WORDS.shownSecret : SITE_LINK_WORDS.shown
}
