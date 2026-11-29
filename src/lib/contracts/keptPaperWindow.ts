/**
 * The builder's window over a site's Turn on panel (punch list #451): its words and its small rules. Pure.
 *
 * The walk is the Document builder's flow, fed from a Contract library entry's settings list as a job's settings
 * page feeds it (`flowDefFromBook`). Here it is walked for a site, so the lines that said *this job* say *this
 * site*, and its last press keeps the words where a job's requires the paper.
 */
import type { PaperDef } from '../documentBuilder/documentBuilder'
import { KEPT_WORDS } from './keptPaper'

/** Settings → Contracts and clauses, where a paper's clauses and its settings list are made. */
export const KEPT_WINDOW_SETTINGS_HREF = '/settings?tab=settings-clauses'

export const KEPT_WINDOW_WORDS = {
  title: 'Build a paper from settings',
  /** The press on the site's panel that opens the window. */
  open: 'Build one from settings',
  /** The press on a built paper's own card, in Settings, that opens the same window on that paper. */
  openFromCard: 'Keep its words as a paper',
  /** Under that press: what the kept paper is for. */
  fromCardHint: 'A site’s secrecy takes a paper of plain words. Keep this paper’s words for one level as such a paper.',
  pickPaper: 'Which paper is it built from?',
  none: 'No paper in the Contract library is built from settings yet.',
  /** With no paper built from settings: what one takes, the door to where it is made, and the road that works today. */
  noneTakes: 'A controller or a dev builds one in Settings. It needs a paper in the library, its clauses and its settings list.',
  noneWording: 'That takes the agreement’s own wording.',
  openSettings: 'Open Contracts and clauses',
  byHand: 'To turn secrecy on today, write the paper by hand. Close this window and press Open the Contract library.',
  noLevels: 'This paper has no levels yet, so it cannot be walked here.',
  gone: 'This paper is no longer built from settings in the Contract library.',
  forSite: 'For this site',
  name: 'Name in the library',
  packet: 'Packet',
  noPacket: 'No packet is made yet. Make one in the Contract library first.',
  /** A blank of the site's that has no value yet, as its line reads once its field was closed. */
  notTyped: 'Not typed yet',
  useThis: 'Use this one',
  keeping: 'Keeping…',
  /** Under the review, in place of a job's *Nothing reaches a signer until this press.* */
  beforeKeep: 'Nobody is asked to sign until secrecy is turned on.',
} as const

/** The toast once the paper is kept. */
export const keptToast = (name: string): string => `${name} is kept in the Contract library.`

/** A library row as the window looks at it for a built paper. */
type BookRow = { id: string; document_name: string; settings_def?: unknown }

/** The library's papers that are built from settings: the ones the window can walk. */
export function builtPapers(book: ReadonlyArray<BookRow>): Array<{ id: string; name: string }> {
  return book
    .filter((b) => b.settings_def != null)
    .map((b) => ({ id: b.id, name: b.document_name }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** The flow's paper for a site: a job's words say *this site*, and the last press keeps the words. */
export function siteFlowDef(def: PaperDef): PaperDef {
  return {
    ...def,
    words: {
      ...def.words,
      offSays: 'Off. This site does not ask for this paper.',
      offReview: 'Off. This site does not ask for this paper. There is nothing to keep.',
      offNote: 'There is nothing to keep while the paper is off.',
      basisAsk: 'Pick the level this site’s paper should express.',
      reviewTitle: 'This site’s paper',
      reviewStep: 'Fill in and read',
      confirmPress: KEPT_WORDS.keep,
      nothingPress: 'Nothing to keep',
      beforeConfirm: KEPT_WINDOW_WORDS.beforeKeep,
    },
  }
}
