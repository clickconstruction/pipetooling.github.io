import type { PortalLang } from './gc/portalI18n'
import { refusalPhone } from './portal/portalFailure'

/**
 * The signing page's words when its link does not load (`/contract/accept`, P5b-1 of GC mode's trade portal,
 * to-dos/gc-mode/mockups/portal-p5b.md on spike/gc-mode). A 404 from `get-contract-for-signer` is a link that no longer
 * works: a newer link replaced it (a resend, the sub portal's sign_link, a trade opening its paper from its portal), or
 * the paper was taken back. The page serves every signer, most with no portal, and a dead token cannot say whose paper
 * it was, so the words name neither.
 */
export const CONTRACT_LINK_GONE_WORDS = 'This link no longer works. A newer link may have replaced it. Ask the office for a new link.'

/** A link the function answered `code: 'expired'`. */
export const CONTRACT_LINK_EXPIRED_WORDS = 'This link has expired. Ask the office for a new link.'

/**
 * A job's paper built from settings that cannot be put together now (`code: 'paper_not_ready'`, punch list #389 step 3):
 * taken off the job, waiting on an attorney's read, or missing a wording. The signer cannot fix any of it, so the words
 * send them to the office. `_shared/clausePaper.ts` says the same sentence.
 */
export const CONTRACT_PAPER_NOT_READY_WORDS = 'This paper is not ready to sign yet. Ask the office that sent it.'

/**
 * An address that came with no token: the page has nothing to ask the office's function for. Since finding 963 it ends
 * in the next step, as the other three do.
 */
export const CONTRACT_LINK_MISSING_WORDS = 'This link is missing required information. Ask the office for a new link.'

/**
 * Why the signing page has no paper to show, kept as a kind and never as a finished sentence (finding 829), so the
 * page can read it again in the other language: a dead link, an expired one, a paper that is not ready, or an
 * address with no token.
 */
export type ContractDeadLinkKind = 'gone' | 'expired' | 'paper_not_ready' | 'missing'

/** The kind of a link that did not load, by its answer. Null for anything the page does not word itself. */
export function contractDeadLinkKind(status: number, code?: string | null): ContractDeadLinkKind | null {
  if (status === 404) return 'gone'
  if (code === 'expired') return 'expired'
  if (code === 'paper_not_ready') return 'paper_not_ready'
  return null
}

/**
 * Each kind's sentence in the two languages the signer's pages read in. The Spanish is formal, as the signing code's
 * page speaks (`CODE_PAGE_WORDS.es`): *enlace* for a link, *documento* for a paper, *la oficina* for the office.
 */
const DEAD_LINK_WORDS: Record<PortalLang, Record<ContractDeadLinkKind, string>> = {
  en: {
    gone: CONTRACT_LINK_GONE_WORDS,
    expired: CONTRACT_LINK_EXPIRED_WORDS,
    paper_not_ready: CONTRACT_PAPER_NOT_READY_WORDS,
    missing: CONTRACT_LINK_MISSING_WORDS,
  },
  es: {
    gone: 'Este enlace ya no funciona. Puede que un enlace más nuevo lo haya reemplazado. Pida un enlace nuevo a la oficina.',
    expired: 'Este enlace ya venció. Pida un enlace nuevo a la oficina.',
    paper_not_ready: 'Este documento todavía no está listo para firmar. Pregunte a la oficina que se lo envió.',
    missing: 'A este enlace le falta información necesaria. Pida un enlace nuevo a la oficina.',
  },
}

/** The sentence of a kind, in English unless the page asks for Spanish. */
export function contractDeadLinkWords(kind: ContractDeadLinkKind, lang: PortalLang = 'en'): string {
  return DEAD_LINK_WORDS[lang][kind]
}

/** The heading over the page with no paper to show. */
export const CONTRACT_DEAD_LINK_HEADING: Record<PortalLang, string> = { en: 'Contract', es: 'Contrato' }

/**
 * The page's own words for a link that did not load: a dead link (404), an expired one (`code: 'expired'`) or a paper
 * that is not ready (`code: 'paper_not_ready'`).
 * Anything else is null, and the page reads the failure's class or the function's own known sentence
 * (`lib/portal/portalFailure.ts`, v2.5965), never other server text.
 * English unless a language is passed, so every caller that passes none reads as it did.
 */
export function contractLinkErrorWords(status: number, code?: string | null, lang: PortalLang = 'en'): string | null {
  const kind = contractDeadLinkKind(status, code)
  return kind ? contractDeadLinkWords(kind, lang) : null
}

/**
 * The office's number for a link that no longer works (punch list #471, step 4): a dead link (404) or an expired one,
 * when the answer carried the number. The page then offers **Call the office** under its words. A paper that is not
 * ready keeps its own sentence and gets no number: the office that sent it is already named there.
 */
export function contractLinkOfficePhone(status: number, code: string | null | undefined, body: unknown): string | null {
  if (status !== 404 && code !== 'expired') return null
  return refusalPhone(body)
}
