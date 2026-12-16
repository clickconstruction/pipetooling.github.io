/**
 * Check my connection (v2.9273): the four timings themselves. Reads only. Nothing is written, kept or sent.
 *
 * The lines run one after another, and so do a line's tries, so none of them waits behind another of ours.
 */
import { APP_VERSION } from './appVersion'
import { BID_LIST_SELECT } from './bids/bidListSelect'
import { CHECK_TRIES, CHECK_TRY_TIMEOUT_MS, type CheckFacts, type CheckLine, type CheckLineKey } from './connectionCheck'
import { supabase } from './supabase'

type TryRun = (signal: AbortSignal, attempt: number) => Promise<boolean>

/** One try: how long `run` took to land, or null when it failed or had not landed in `timeoutMs`. */
export async function timeTry(run: (signal: AbortSignal) => Promise<boolean>, timeoutMs: number = CHECK_TRY_TIMEOUT_MS, clock: () => number = () => performance.now()): Promise<number | null> {
  const ctl = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const started = clock()
  try {
    const landed = await Promise.race([
      run(ctl.signal),
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => {
          ctl.abort()
          resolve(false)
        }, timeoutMs)
      }),
    ])
    return landed ? Math.max(0, clock() - started) : null
  } catch {
    return null
  } finally {
    if (timer != null) clearTimeout(timer)
  }
}

/** The site: one small file, with an address no cache has seen. */
const siteTry: TryRun = async (signal, attempt) => {
  const res = await fetch(`/favicon.svg?check=${Date.now()}-${attempt}`, { cache: 'no-store', signal })
  if (!res.ok) return false
  await res.arrayBuffer()
  return true
}

/** The API: its health address, which reads no table. */
const apiTry: TryRun = async (signal) => {
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/health`, { headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY }, cache: 'no-store', signal })
  if (!res.ok) return false
  await res.arrayBuffer()
  return true
}

/** A small read: the person's own account row. */
function smallReadTry(userId: string): TryRun {
  return async (signal) => {
    const { error } = await supabase.from('users').select('id').eq('id', userId).limit(1).abortSignal(signal)
    return !error
  }
}

/** The Bid Board's read: the same list the board asks for. Its rows are thrown away. */
const bidBoardTry: TryRun = async (signal) => {
  const { error } = await supabase.from('bids').select(BID_LIST_SELECT).is('adopted_into_bid_id', null).order('bid_due_date', { ascending: false, nullsFirst: true }).abortSignal(signal)
  return !error
}

export interface ConnectionCheckArgs {
  userId: string
  /** False for a role that cannot open Bids: the line is left out. */
  withBidBoard: boolean
  /** Called as each line starts. */
  onStart?: (key: CheckLineKey, keys: ReadonlyArray<CheckLineKey>) => void
  /** Called as each line lands, with every line so far. */
  onLine?: (lines: ReadonlyArray<CheckLine>) => void
  /** False once the caller has gone: the run stops before its next try. */
  alive?: () => boolean
}

export function checkLineKeysFor(withBidBoard: boolean): CheckLineKey[] {
  return withBidBoard ? ['site', 'api', 'smallRead', 'bidBoard'] : ['site', 'api', 'smallRead']
}

export async function runConnectionCheck(args: ConnectionCheckArgs): Promise<CheckLine[]> {
  const runs: Record<CheckLineKey, TryRun> = { site: siteTry, api: apiTry, smallRead: smallReadTry(args.userId), bidBoard: bidBoardTry }
  const keys = checkLineKeysFor(args.withBidBoard)
  const alive = args.alive ?? (() => true)
  const lines: CheckLine[] = []
  for (const key of keys) {
    if (!alive()) break
    args.onStart?.(key, keys)
    const tries: Array<number | null> = []
    for (let attempt = 0; attempt < CHECK_TRIES; attempt++) {
      if (!alive()) break
      tries.push(await timeTry((signal) => runs[key](signal, attempt)))
    }
    lines.push({ key, tries })
    args.onLine?.([...lines])
  }
  return lines
}

/** Where and when the check ran, as the browser tells it. */
export function checkFactsNow(role: string | null): CheckFacts {
  const nav = typeof navigator === 'undefined' ? null : (navigator as Navigator & { connection?: { effectiveType?: string } })
  return {
    browser: nav?.userAgent ?? '',
    build: APP_VERSION,
    connection: nav?.connection?.effectiveType ?? null,
    when: new Date().toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }),
    role,
  }
}
