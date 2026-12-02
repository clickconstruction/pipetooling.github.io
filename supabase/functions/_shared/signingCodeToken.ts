/**
 * A signing link's token (punch list #458, step 4): 32 random bytes in hex, and the SHA-256 of a token in hex, which
 * is all a row ever keeps. The same two a paper's own signing link is made with (`send-contract-for-signature`). A
 * signing code's own token is shorter since v2.9162, so its code is small enough to carry a mark (`randomCodeToken`).
 * Web Crypto only, so it runs in the functions and under vitest.
 */

import { SIGNING_CODE_TOKEN_LENGTH, signingCodeTokenFrom } from './signingCode.ts'

const hex = (bytes: Uint8Array): string => Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('')

/** A new token: 64 hex characters. */
export function randomUrlToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return hex(bytes)
}

/** SHA-256 of a string, in hex. */
export async function sha256Hex(value: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
}

/** A new token for a signing code itself (punch list #471, step 2): 15 letters, 75 bits, as `signingCode.ts` words it. */
export function randomCodeToken(): string {
  const bytes = new Uint8Array(SIGNING_CODE_TOKEN_LENGTH)
  crypto.getRandomValues(bytes)
  return signingCodeTokenFrom(bytes)
}
