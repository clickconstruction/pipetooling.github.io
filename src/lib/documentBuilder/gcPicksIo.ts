/**
 * A GC's picks, read and marked by the office (punch list #404, step 10). Row security decides who: a dev alone
 * reads `document_builder_picks` and switches `document_builders.gc_picks`, so any other caller reads an empty list
 * and lands no write. Browser io, not pure. The rows' shape and words are `gcPicks.ts`.
 *
 * The table, the column and the function are younger than the generated types, so the client is cast once here. The
 * types PR after the push takes the cast away. A database ahead of the push answers a refusal in words.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import type { Landed } from './documentBuildersIo'
import { GC_CAN_WORDS, gcPicksRowFrom, sortGcPicks, type GcPicksRow } from './gcPicks'

const db = supabase as unknown as SupabaseClient

export type GcPicksRead = { canSend: boolean; rows: GcPicksRow[] }

/** Whether a GC may send picks from this builder, and every send of picks so far. Throws with the reason, for the retry panel. */
export async function readGcPicks(builderKey: string): Promise<GcPicksRead> {
  const builder = await withSupabaseRetry<{ gc_picks: boolean | null } | null>(() => db.from('document_builders').select('key, gc_picks').eq('key', builderKey).maybeSingle(), 'read what a GC can do')
  const canSend = builder?.gc_picks === true
  const sends = (await withSupabaseRetry<Array<{ id: string; customer_id: string | null }>>(() => db.from('document_builder_sends').select('id, customer_id').eq('builder_key', builderKey).is('sheet_id', null), 'read the sends to GCs')) ?? []
  if (sends.length === 0) return { canSend, rows: [] }
  const picks = (await withSupabaseRetry<unknown[]>(() => db.from('document_builder_picks').select('id, send_id, revision, settings, sent_at, read_at, read_by_name').in('send_id', sends.map((s) => s.id)).order('sent_at', { ascending: false }).limit(200), 'read the picks GCs sent')) ?? []
  if (picks.length === 0) return { canSend, rows: [] }
  const customerIds = [...new Set(sends.map((s) => s.customer_id).filter((id): id is string => typeof id === 'string'))]
  const customers = customerIds.length ? ((await withSupabaseRetry<Array<{ id: string; name: string | null }>>(() => db.from('customers').select('id, name').in('id', customerIds), 'read the GCs')) ?? []) : []
  const nameOfSend = new Map(sends.map((s) => [s.id, customers.find((c) => c.id === s.customer_id)?.name ?? '']))
  const rows: GcPicksRow[] = []
  for (const raw of picks) {
    const sendId = typeof raw === 'object' && raw !== null ? (raw as { send_id?: unknown }).send_id : null
    const row = gcPicksRowFrom(raw, typeof sendId === 'string' ? (nameOfSend.get(sendId) ?? '') : '')
    if (row) rows.push(row)
  }
  return { canSend, rows: sortGcPicks(rows) }
}

/** Switches what a GC can do. A caller row security turns away lands on no row, and reads that as a refusal. */
export async function setGcCanSendPicks(builderKey: string, on: boolean): Promise<Landed<boolean>> {
  try {
    const { data, error } = await db.from('document_builders').update({ gc_picks: on }).eq('key', builderKey).select('key, gc_picks')
    if (error) return { ok: false, error: formatErrorMessage(error, GC_CAN_WORDS.notSaved) }
    const row = Array.isArray(data) ? (data[0] as { gc_picks?: boolean | null } | undefined) : undefined
    if (!row) return { ok: false, error: `${GC_CAN_WORDS.notSaved} Only a dev changes it while the Document builder is built.` }
    return { ok: true, value: row.gc_picks === true }
  } catch (e) {
    return { ok: false, error: formatErrorMessage(e, GC_CAN_WORDS.notSaved) }
  }
}

/** Marks one send of picks as read, once. A second call answers the first reader. */
export async function markGcPicksRead(id: string): Promise<Landed<{ readAt: string; readByName: string }>> {
  try {
    const { data, error } = await db.rpc('document_builder_picks_mark_read', { p_id: id })
    if (error) return { ok: false, error: formatErrorMessage(error, GC_CAN_WORDS.notRead) }
    const out = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>
    if (typeof out.read_at !== 'string') return { ok: false, error: GC_CAN_WORDS.notRead }
    return { ok: true, value: { readAt: out.read_at, readByName: typeof out.read_by_name === 'string' ? out.read_by_name : '' } }
  } catch (e) {
    return { ok: false, error: formatErrorMessage(e, GC_CAN_WORDS.notRead) }
  }
}
