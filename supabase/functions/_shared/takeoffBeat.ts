// The takeoff tool's beat, the pure half (punch list #475, the owner's ask of 2026-12-09, pick 6). The takeoff tool
// is another app with its own accounts. Once a minute, while a person is at work in one of its projects, its own
// server tells this app so, and the time counts as seen time on the bid that holds the project's link. This file
// reads the body, compares the bridge secret, and words the answer. The edge function takeoff-beat does the rest.
//
// The body: { ct_user_id, tokens, seconds }.
//   ct_user_id  the takeoff tool's account id. The person here is the one whose users.counttooling_user_id it is.
//   tokens      the t=<uuid> tokens of the project's view links. A bid holds one once its counts were copied in.
//   seconds     how long the person was at work since the last beat, up to 60.
// No name, no plan and no figure crosses.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The most tokens one beat may carry. A project has a handful of view links. */
export const TAKEOFF_BEAT_MAX_TOKENS = 20
/** The most seconds one beat may add. The takeoff tool beats once a minute. */
export const TAKEOFF_BEAT_MAX_SECONDS = 60

export type TakeoffBeat = { ctUserId: string; tokens: string[]; seconds: number }
export type TakeoffBeatRead = { ok: true; beat: TakeoffBeat } | { ok: false; error: string }

/** Reads a beat's body. A body it cannot read is refused in words, so the other side can mend its call. */
export function readTakeoffBeat(body: unknown): TakeoffBeatRead {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'Send a JSON object with ct_user_id, tokens and seconds.' }
  const b = body as Record<string, unknown>
  const ctUserId = typeof b.ct_user_id === 'string' ? b.ct_user_id.trim().toLowerCase() : ''
  if (!UUID.test(ctUserId)) return { ok: false, error: 'ct_user_id must be the account id, a uuid.' }
  if (!Array.isArray(b.tokens)) return { ok: false, error: 'tokens must be a list of view-link tokens.' }
  const tokens: string[] = []
  for (const t of b.tokens) {
    if (typeof t !== 'string') continue
    const token = t.trim().toLowerCase()
    if (UUID.test(token) && !tokens.includes(token)) tokens.push(token)
    if (tokens.length >= TAKEOFF_BEAT_MAX_TOKENS) break
  }
  const raw = typeof b.seconds === 'number' && Number.isFinite(b.seconds) ? b.seconds : TAKEOFF_BEAT_MAX_SECONDS
  const seconds = Math.min(TAKEOFF_BEAT_MAX_SECONDS, Math.max(0, Math.round(raw)))
  return { ok: true, beat: { ctUserId, tokens, seconds } }
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
}

/**
 * Whether the header carries the bridge secret. Both are hashed first, so the two sides are always the same length,
 * and every byte is compared whatever the ones before it were: the compare takes the same time for any header. A
 * secret that is not set matches nothing.
 */
export async function bridgeSecretMatches(got: string | null | undefined, expected: string | null | undefined): Promise<boolean> {
  if (!got || !expected) return false
  const [a, b] = await Promise.all([sha256(got), sha256(expected)])
  let differs = a.length ^ b.length
  for (let i = 0; i < a.length; i++) differs |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return differs === 0
}

/** What the database function answers, as the door says it: counted, or why not. */
export function takeoffBeatAnswer(word: unknown): { counted: boolean; why?: string } {
  if (word === 'counted') return { counted: true }
  return { counted: false, why: typeof word === 'string' && word ? word : 'not counted' }
}
