/**
 * The id a signing code's page keeps on the device (punch list #471, step 3). The page asks a name and nothing else,
 * so a person on a code is their name with the device it was typed on: the same phone and name come back to the paper
 * they started, and two people on one phone each get a paper of their own (`walkUpEntry`,
 * `supabase/functions/_shared/signingCode.ts`).
 *
 * It is random, says nothing of the device or of who holds it, and is kept in the browser's own store under one key.
 * A browser that blocks the store gets an id for as long as the page stands, so the page still works. The function
 * reads 16 to 64 letters, digits and hyphens (`signingDevice`).
 *
 * The store and the random bytes are handed in, so it runs under vitest.
 */
import { signingDevice } from '../../../supabase/functions/_shared/signingCode'

export { signingDevice }

/** The key the id is kept under. */
export const SIGNING_DEVICE_KEY = 'pipetooling-signing-device'

/** The store as far as this file drives it. */
export type DeviceStore = Pick<Storage, 'getItem' | 'setItem'>

/** The device's own store, or null where a browser blocks it. */
export function deviceStore(): DeviceStore | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

/** Sixteen random bytes, as the browser makes them. */
function randomBytes(): Uint8Array {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return bytes
}

/** A new id: 32 hex characters from 16 random bytes. */
export function newSigningDeviceId(bytes: Uint8Array = randomBytes()): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** The id of a page whose browser keeps nothing: it lasts as long as the page. */
let unkept: string | null = null

/**
 * This device's id: the one kept, else a new one, kept. A kept value that does not read right is replaced. Where the
 * store cannot be read or written, the id is held for the page's own life.
 */
export function signingDeviceId(store: DeviceStore | null = deviceStore(), make: () => string = newSigningDeviceId): string {
  try {
    const kept = signingDevice(store?.getItem(SIGNING_DEVICE_KEY))
    if (kept) return kept
  } catch {
    // A store that cannot be read is no store.
  }
  const id = unkept ?? make()
  try {
    if (store) {
      store.setItem(SIGNING_DEVICE_KEY, id)
      return id
    }
  } catch {
    // A store that cannot be written keeps nothing: the id stands for this page.
  }
  unkept = id
  return id
}

/** For tests: forget the id held for a page whose browser keeps nothing. */
export function forgetUnkeptSigningDevice(): void {
  unkept = null
}
