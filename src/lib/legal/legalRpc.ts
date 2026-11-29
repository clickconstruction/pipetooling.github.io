import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'

/**
 * The two calls every legal write goes through: one answers an error or null, the other hands back the RPC's own answer too.
 * Their home is here, under `src/lib`, so the lowest layer can name them without reading the hook
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/hooks/useLegalMatters.ts` exports them again.
 */

// The legal_* RPCs go through an untyped client, as the hook's reads do.
const db = supabase as unknown as SupabaseClient

/** Like `legalRpc`, with the RPC's own answer (e.g. `matter_id` from `legal_mark_attorney_ready`). */
export async function legalRpcData(fn: string, args: Record<string, unknown>): Promise<{ error: string | null; data: Record<string, unknown> | null }> {
  const { data, error } = await db.rpc(fn, args)
  if (error) return { error: error.message, data: null }
  const rec = (data ?? null) as Record<string, unknown> | null
  return rec && typeof rec.error === 'string' ? { error: rec.error, data: rec } : { error: null, data: rec }
}

/** Typed wrappers over the PR 2 RPCs; each resolves to an error message or null. */
export async function legalRpc(fn: string, args: Record<string, unknown>): Promise<string | null> {
  const { data, error } = await db.rpc(fn, args)
  if (error) return error.message
  const rec = (data ?? null) as { error?: string } | null
  return rec && typeof rec.error === 'string' ? rec.error : null
}
