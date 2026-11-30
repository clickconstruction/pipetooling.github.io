/**
 * A signing code's token (punch list #458, step 4): 32 random bytes in hex, and the SHA-256 of a token in hex, which
 * is all a row ever keeps. The same two a paper's own signing link is made with (`send-contract-for-signature`).
 * Web Crypto only, so it runs in the functions and under vitest.
 */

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
