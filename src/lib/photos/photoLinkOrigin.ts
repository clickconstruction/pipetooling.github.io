/**
 * The host a job's photo link is handed out on (punch list #501, step 5). Pure.
 *
 * The Worker on the company's short host, `portal-link-shell` on `my.clickplumbing.com`, answers `/ph/<link>` with a
 * card, the company's picture and the words *Job photos*, and bounces to the app's `/ph/:link` page with the link's
 * letters kept as they are, since a link tells capitals from small letters. So a link sent in a text shows as a card.
 * The repo's copy of the Worker is `scripts/cloudflare/portal-link-shell.worker.js`, and `photoLinkCard.test.ts` runs
 * it against the address made here.
 *
 * This lives beside the photo link and not in `lib/portal/portalShortOrigin.ts`, where the estimate's and the bill's
 * short hosts are: that file is copied into the edge functions, so a line added there would owe their deploys.
 */
import { APP_ORIGIN } from '../appOrigin'

/** The short host. Null hands every link out on the origin that served the app, the switch if the route ever goes. */
export const PHOTO_LINK_SHORT_ORIGIN: string | null = 'https://my.clickplumbing.com'

/**
 * The origin a job's photo link is handed out on, given the origin that served the app. Only the production app
 * hands out the short host, since the Worker bounces to the production app and nowhere else. A dev server or a
 * preview keeps its own origin, so a link made there opens the page that same build serves.
 */
export function photoLinkOrigin(appOrigin: string, shortOrigin: string | null = PHOTO_LINK_SHORT_ORIGIN): string {
  const own = appOrigin.replace(/\/+$/, '')
  return shortOrigin && own === APP_ORIGIN ? shortOrigin.replace(/\/+$/, '') : own
}
