/**
 * A sign-in link's landing (run 23, the simulator's A). The emailed sign-in link and View as land
 * with two tokens after `#`. The app takes them out of the address first, so Back cannot return to
 * them, and then stores the session, which is one call over the network. For the length of that
 * call the tokens are in neither the address nor the device's storage.
 *
 * The self-update's first look (`decideAutoReload`, *first paint, untouched*) held for typed words,
 * an unsaved hold, a write in flight, a focused field and an open window. A landing is none of
 * those: the call that stores the session is a read. A phone holding an old copy of the app
 * reloaded inside the gap and came back on the sign-in page with the link already spent.
 *
 * `landSignInLink` takes one of the page's own unsaved-work holds before the address is cleared
 * and gives it back when the store settles, whichever way. The self-update stands down for a hold
 * at both looks, so all this can do to it is make an update wait. Pure: the acts are passed in.
 */

/** The hold's label, read by `unsavedHoldLabels`. */
export const SIGN_IN_LINK_HOLD = 'A sign-in link landing'

export type SignInLinkTokens = { accessToken: string; refreshToken: string }

/** The two tokens of a sign-in link's address, or null when the address carries no such link. */
export function signInLinkTokens(hash: string | null | undefined): SignInLinkTokens | null {
  const raw = (hash ?? '').replace(/^#/, '')
  if (!raw) return null
  const params = new URLSearchParams(raw)
  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')
  if (!accessToken || !refreshToken || params.get('type') !== 'magiclink') return null
  return { accessToken, refreshToken }
}

/**
 * Hold, clear the address, store, give the hold back. The hold is taken first: nothing may reload
 * the page between the address losing the tokens and the device holding the session.
 */
export async function landSignInLink<R>(acts: {
  /** Takes the hold and answers the function that gives it back (`holdUnsavedWork`). */
  hold: (label: string) => () => void
  /** Takes the tokens out of the address. */
  clearAddress: () => void
  /** Stores the session. Its answer is handed back as it came. */
  store: () => Promise<R>
}): Promise<R> {
  const release = acts.hold(SIGN_IN_LINK_HOLD)
  try {
    acts.clearAddress()
    return await acts.store()
  } finally {
    release()
  }
}
