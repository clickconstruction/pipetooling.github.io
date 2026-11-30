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
 * Pure but for the three functions at the foot, which read and write this tab's session storage and never throw.
 */
import { PERSON_PAPER_LINK_DAYS } from './personPaperSend'

/** The one key the tab keeps its links under. */
export const KEPT_LINKS_KEY = 'pt:signing-links:v1'
/** The most links a tab keeps: the oldest goes first. */
export const KEPT_LINKS_MAX = 40

/** A link as the tab keeps it. */
export type KeptSigningLink = { url: string; madeAtMs: number }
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
    const v = (typeof value === 'object' && value !== null ? value : {}) as { url?: unknown; madeAtMs?: unknown }
    if (!id || typeof v.url !== 'string' || !/\/contract\/accept\?/.test(v.url) || typeof v.madeAtMs !== 'number') continue
    if (nowMs - v.madeAtMs > PERSON_PAPER_LINK_DAYS * 86400000 || v.madeAtMs > nowMs + 60000) continue
    out[id] = { url: v.url, madeAtMs: v.madeAtMs }
  }
  return out
}

/** The links with one more kept. A paper keeps one link, its newest, and the oldest paper goes when the tab holds too many. */
export function withKeptLink(all: KeptSigningLinks, documentId: string, url: string, nowMs: number): KeptSigningLinks {
  const id = documentId.trim()
  if (!id || !/\/contract\/accept\?/.test(url)) return all
  const next: KeptSigningLinks = { ...all, [id]: { url, madeAtMs: all[id]?.url === url ? all[id]!.madeAtMs : nowMs } }
  const ids = Object.keys(next).sort((a, b) => next[b]!.madeAtMs - next[a]!.madeAtMs)
  return Object.fromEntries(ids.slice(0, KEPT_LINKS_MAX).map((k) => [k, next[k]!]))
}

/** The links with one paper's dropped. */
export function withoutKeptLink(all: KeptSigningLinks, documentId: string): KeptSigningLinks {
  if (!(documentId in all)) return all
  const { [documentId]: _gone, ...rest } = all
  return rest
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

/** Keep the link this tab just made, or was just shown, for a paper. */
export function keepSigningLink(documentId: string, url: string): void {
  write(withKeptLink(read(), documentId, url, Date.now()))
}

/** The link this tab holds for a paper, or null. */
export function keptSigningLink(documentId: string | null | undefined): string | null {
  return documentId ? (read()[documentId]?.url ?? null) : null
}

/** Drop a paper's kept link: it is signed, no longer out, or emailed again. */
export function dropSigningLink(documentId: string): void {
  const all = read()
  if (documentId in all) write(withoutKeptLink(all, documentId))
}
