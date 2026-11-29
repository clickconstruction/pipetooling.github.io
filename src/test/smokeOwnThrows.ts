/**
 * The one page error the smoke suite makes itself (finding 569).
 *
 * `serviceWorkers: 'block'` in `playwright.config.ts` is, inside Playwright, one line run in every frame before the
 * page's own code: `if (navigator.serviceWorker) navigator.serviceWorker.register = …`. In a frame that is
 * sandboxed without `allow-same-origin`, reading that property throws a `SecurityError`, and Playwright reports
 * it as the page's. Settings draws such frames, the sample emails among them, so from the day the suite stopped
 * installing the worker (finding 483) one test read 53 of these and failed, on a page that had thrown nothing.
 *
 * What tells it from the app's own: its stack names no file of any site, only the injected line (`<anonymous>`).
 * The same words thrown by a file of the app are the app's and are kept.
 *
 * Pure, and read by `e2e/fixtures.ts`, whose `pageErrors` every spec lists page errors through.
 */

const WORKER_READ_REFUSED = /Failed to read the 'serviceWorker' property from 'Navigator'/
const A_FILE_OF_A_SITE = /https?:\/\//

/** True when a page error is the suite's own worker line throwing in a sandboxed frame, and not the page's. */
export function isOwnWorkerBlockThrow(error: { message?: string; stack?: string }): boolean {
  if (!WORKER_READ_REFUSED.test(error.message ?? '')) return false
  return !A_FILE_OF_A_SITE.test(error.stack ?? '')
}
