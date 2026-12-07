/**
 * The one question a box's own address asks about a box that is not among the chosen job's (finding 991, v2.9450):
 * `box_reach` answers one word, never the job. The words are in `boxReach.ts`.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { boxReachOf, type BoxReach } from './boxReach'

const db = supabase as unknown as SupabaseClient

/** What the reader may be told of the box with this id; null for an answer this build does not know. Throws on a failed call. */
export async function fetchBoxReach(containerId: string): Promise<BoxReach | null> {
  const { data, error } = await db.rpc('box_reach' as never, { p_container_id: containerId } as never)
  if (error) throw error
  return boxReachOf(data)
}
