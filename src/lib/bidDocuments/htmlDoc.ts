/**
 * Shared primitives for the Bids document builders (cover letter, RFI, PO, etc.).
 *
 * Canonical home for `escapeHtml` / `addressLines` (previously inlined in
 * `src/pages/Bids.tsx`) plus the `printHtmlInNewWindow` side-effect helper that wraps the
 * repeated "open a blank window, write HTML, print, close" boilerplate.
 *
 * NOTE: `src/lib/buildBidPricingPackageHtml.ts` keeps its own `escapeHtml` on purpose — that
 * file is mirrored 1:1 with the Deno Edge copy (`supabase/functions/_shared/bidPricingPackage.ts`)
 * and must stay self-contained, so it is intentionally not consolidated here.
 *
 * Pure except for `printHtmlInNewWindow`, which touches `window`.
 */

// v2.6804: the function lives in a file with no browser global, so a kernel the edge copies can import it.
import { escapeHtml } from './escapeHtml'
export { escapeHtml }
// #491 PR 9: the same for `addressLines`, which the change order's kernel reaches on the edge.
export { addressLines } from './addressLines'

/** Open a blank window, write the HTML document, trigger print, and close after printing. */
export function printHtmlInNewWindow(html: string): void {
  const win = window.open('', '_blank')
  if (!win) return
  win.document.write(html)
  win.document.close()
  win.focus()
  win.print()
  win.onafterprint = () => win.close()
}
