/**
 * How far a sign out reaches (punch list #524, way 1). The app's one Sign out ended the login on every phone and
 * computer, since the auth library's default is its widest. So a person who signed a phone out to change login
 * ended their desk's session too. There are now two presses, each named for what it ends:
 *
 *   - Sign out on this device: this device's session alone. Every other phone and computer stays signed in.
 *   - Sign out everywhere: what Sign out always did.
 *
 * The steps after the call are the old Sign out's own, for both: the stored sign-in is dropped so the next full
 * load finds no session, and the page goes to the sign-in page.
 */
import { supabase } from './supabase'
import { leaveSignInNotice } from './signInNotice'

export type SignOutReach = 'device' | 'everywhere'

export const SIGN_OUT_WORDS = {
  device: 'Sign out on this device',
  everywhere: 'Sign out everywhere',
  deviceWhy: 'Your other phones and computers stay signed in.',
  everywhereWhy: 'Ends this login on every phone and computer.',
  /** What the sign-in page says after a device's own sign out. */
  deviceNotice: 'Signed out on this device. Your other phones and computers are still signed in.',
} as const

export const SIGN_OUT_SIGN_IN_PATH = '/sign-in'

/** The auth library's name for each reach. */
export function signOutScope(reach: SignOutReach): 'local' | 'global' {
  return reach === 'device' ? 'local' : 'global'
}

export type SignOutIo = {
  signOut: (scope: 'local' | 'global') => Promise<unknown>
  /** Drop the stored sign-in on this device. */
  forgetSessionHere: () => void
  /** Leave words for the sign-in page. */
  leaveNotice: (words: string) => void
  /** A full load of a path. */
  go: (path: string) => void
}

/** Sign out as far as `reach` says, then open the sign-in page. */
export async function signOutWithReach(reach: SignOutReach, io: SignOutIo): Promise<void> {
  await io.signOut(signOutScope(reach))
  io.forgetSessionHere()
  if (reach === 'device') {
    try {
      io.leaveNotice(SIGN_OUT_WORDS.deviceNotice)
    } catch {
      /* the line is a courtesy: the sign out must not wait on it */
    }
  }
  io.go(SIGN_OUT_SIGN_IN_PATH)
}

/** The same on this browser: the Supabase client, this device's storage and a full load. */
export function signOutHere(reach: SignOutReach): Promise<void> {
  return signOutWithReach(reach, {
    signOut: (scope) => supabase.auth.signOut({ scope }),
    forgetSessionHere: () => {
      if (typeof localStorage === 'undefined') return
      Object.keys(localStorage)
        .filter((key) => key.startsWith('sb-'))
        .forEach((key) => localStorage.removeItem(key))
    },
    leaveNotice: (words) => leaveSignInNotice(words),
    go: (path) => {
      window.location.href = path
    },
  })
}
