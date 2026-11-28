/**
 * The names a thread window's URL carries (`useThreadWindow`): `?thread=<contact id>&at=<message id>`, and with
 * them a nudge or a reply kind. Their home is here, under `src/lib`, so a kernel that writes a thread's link can
 * read them without the hook (punch list #434: a lower layer reads nothing from one above it,
 * `npm run check:layers`).
 * `src/components/gc/messages/useThreadWindow.ts` exports them again.
 */

export const THREAD_PARAM = 'thread'
export const THREAD_AT_PARAM = 'at'
export const THREAD_NUDGE_PARAM = 'nudge'
export const THREAD_REPLY_PARAM = 'reply'
