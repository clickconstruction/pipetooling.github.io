/**
 * A signing link, kept by the tab that made it (finding 691, punch list #458). The database keeps only a hash of a
 * signing link, so a link can be drawn once: close the **Signing link** window and the only road back to a code was
 * **Show the signing link**, which makes a new link and ends the one a person just scanned. Their open page then
 * could not record the signature.
 *
 * So the tab that made a link keeps it for that tab's life, in the tab's own session storage and nowhere else. While
 * it holds one, the paper's line offers **Show the code again**, which opens the same link and makes nothing. The
 * line's own press is unchanged: it still makes a new link, and the confirm still says the one before stops working.
 *
 * A kept link is dropped when the paper reads signed or is no longer out, when this tab emails the paper again, and
 * after the 14 days a link works. Another tab or another person may have made a newer link since: the kept one then
 * opens a page that says the link was replaced, and nothing is lost by showing it.
 *
 * Beside the link the tab keeps the opened stamp the paper's row had before the link was made (finding 709). The
 * window that shows the link again is handed that stamp, so a paper opened on this link reads *Opened* from the
 * first draw. Handed the stamp as it stands now, the window read *Waiting* until someone opened the paper once more.
 *
 * Pure but for the three functions at the foot, which read and write this tab's session storage and never throw.
 */
import { PERSON_PAPER_LINK_DAYS } from './personPaperSend'

/** The one key the tab keeps its links under. */
export const KEPT_LINKS_KEY = 'pt:signing-links:v1'
/** The most links a tab keeps: the oldest goes first. */
export const KEPT_LINKS_MAX = 40

/**
 * A link as the tab keeps it. `before` is the opened stamp the paper's row had before this link was made, null for
 * a paper never opened. It is left out when the tab never learned it.
 */
export type KeptSigningLink = { url: string; madeAtMs: number; before?: string | null }
export type KeptSigningLinks = Record<string, KeptSigningLink>

/** The press that shows a kept link again. */
export const SHOW_CODE_AGAIN_LABEL = 'Show the code again'

/** The links a stored string holds, with every one that is malformed or past its 14 days left out. */
export function keptLinksFrom(raw: string | null | undefined, nowMs: number): KeptSigningLinks {
  let parsed: unknown = null
  try {
    parsed = raw ? JSON.parse(raw) : null
  } catch {
    parsed = null
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
  const out: KeptSigningLinks = {}
  for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
    const v = (typeof value === 'object' && value !== null ? value : {}) as { url?: unknown; madeAtMs?: unknown; before?: unknown }
    if (!id || typeof v.url !== 'string' || !/\/contract\/accept\?/.test(v.url) || typeof v.madeAtMs !== 'number') continue
    if (nowMs - v.madeAtMs > PERSON_PAPER_LINK_DAYS * 86400000 || v.madeAtMs > nowMs + 60000) continue
    out[id] = { url: v.url, madeAtMs: v.madeAtMs, ...(typeof v.before === 'string' || v.before === null ? { before: v.before } : {}) }
  }
  return out
}

/**
 * The links with one more kept. A paper keeps one link, its newest, and the oldest paper goes when the tab holds too
 * many. `before` is the opened stamp from before the link was made, left out (undefined) when it is not known. The
 * same link kept again keeps the moment it was made and the first stamp the tab learned for it.
 */
export function withKeptLink(all: KeptSigningLinks, documentId: string, url: string, nowMs: number, before?: string | null): KeptSigningLinks {
  const id = documentId.trim()
  if (!id || !/\/contract\/accept\?/.test(url)) return all
  const same = all[id]?.url === url ? all[id]! : null
  const stamp = same && same.before !== undefined ? same.before : before
  const next: KeptSigningLinks = { ...all, [id]: { url, madeAtMs: same ? same.madeAtMs : nowMs, ...(stamp !== undefined ? { before: stamp } : {}) } }
  const ids = Object.keys(next).sort((a, b) => next[b]!.madeAtMs - next[a]!.madeAtMs)
  return Object.fromEntries(ids.slice(0, KEPT_LINKS_MAX).map((k) => [k, next[k]!]))
}

/** The links with one paper's dropped. */
export function withoutKeptLink(all: KeptSigningLinks, documentId: string): KeptSigningLinks {
  if (!(documentId in all)) return all
  const { [documentId]: _gone, ...rest } = all
  return rest
}

/**
 * The stamp to hand the window that shows a kept link again (finding 709): the opened stamp from before the link was
 * made, so any look at this link reads as opened. `viewedNow` is the row's stamp as it stands, undefined when it
 * could not be read. A link kept with no stamp falls back on its own moment: a look after the link was made counts,
 * and one from before it does not. Undefined leaves it to the window's first read.
 */
export function keptLinkBefore(kept: KeptSigningLink, viewedNow: string | null | undefined): string | null | undefined {
  if (kept.before !== undefined) return kept.before
  if (viewedNow === undefined) return undefined
  const ms = viewedNow ? Date.parse(viewedNow) : NaN
  return !Number.isNaN(ms) && ms > kept.madeAtMs ? null : viewedNow
}

// ── This tab's storage ────────────────────────────────────────────────────────────────────────────────────────────────

function read(): KeptSigningLinks {
  try {
    return keptLinksFrom(window.sessionStorage.getItem(KEPT_LINKS_KEY), Date.now())
  } catch {
    return {}
  }
}

function write(all: KeptSigningLinks): void {
  try {
    window.sessionStorage.setItem(KEPT_LINKS_KEY, JSON.stringify(all))
  } catch {
    // A tab that cannot keep it only loses Show the code again.
  }
}

/** Keep the link this tab just made, or was just shown, for a paper, with the opened stamp from before it when known. */
export function keepSigningLink(documentId: string, url: string, before?: string | null): void {
  write(withKeptLink(read(), documentId, url, Date.now(), before))
}

/** The link this tab holds for a paper, or null. */
export function keptSigningLink(documentId: string | null | undefined): string | null {
  return keptSigningLinkEntry(documentId)?.url ?? null
}

/** The link this tab holds for a paper as it keeps it, with its moment and its stamp, or null. */
export function keptSigningLinkEntry(documentId: string | null | undefined): KeptSigningLink | null {
  return documentId ? (read()[documentId] ?? null) : null
}

/** Drop a paper's kept link: it is signed, no longer out, or emailed again. */
export function dropSigningLink(documentId: string): void {
  const all = read()
  if (documentId in all) write(withoutKeptLink(all, documentId))
}
