/**
 * The *A new version is ready* pill waits while a paper is open to be signed (finding 836). A signer on the signing
 * code's page or on their own signing page is a visitor in the middle of one thing: reading a paper and signing it.
 * The pill drew over that page with **Reload** and **Not now**, which are words about our app and none of theirs.
 * The owner's answer, 2026-12-02: "Yes, hold it".
 *
 * A page says its paper is open with `holdUpdatePillForSigning`, and lets go when the paper is signed or the page is
 * left. While any page holds, the pill waits (`updatePillStands`). The pill a person is in the middle of answering,
 * the warning over typed words or *Updating…*, never waits. Module state, as the phone sheet's store is.
 *
 * A second holder since finding 865: the permit skim's answer bar, for the few seconds an answer is held with its
 * reasons and **Undo** at the foot of the window (`useAnswerBarHoldsUpdatePill`). One store, since the pill asks one
 * question of it: is the foot of this page taken by something a person is in the middle of?
 *
 * Since v2.9297 a page inside the Layout draws the plain notice as a line above the app's bar (`updateLine.ts`), which
 * is never at the foot, so the hold is felt only where the pill is still drawn: the signing pages, which have no Layout.
 */
let holds = 0
const listeners = new Set<() => void>()

const tell = () => listeners.forEach((cb) => cb())

/** A paper is open to be signed. Call what comes back once, when it is signed or the page is left. */
export function holdUpdatePillForSigning(): () => void {
  holds += 1
  tell()
  let released = false
  return () => {
    if (released) return
    released = true
    holds = Math.max(0, holds - 1)
    tell()
  }
}

export function isUpdatePillHeldForSigning(): boolean {
  return holds > 0
}

export function subscribeUpdatePillSigningHold(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** Test seam: the store is module state. */
export function resetUpdatePillSigningHoldForTests(): void {
  holds = 0
  listeners.clear()
}
