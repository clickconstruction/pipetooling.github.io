/**
 * State roll → Screen, the read and the write (punch list #450, PR 10). Both run as the signed-in person: the Hiring
 * board's own policies decide who may read a card and who may add one, and the roll's sheet opens to the Hiring
 * switch alone, which is who may add.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { resolveCompanyOwnerUserId } from '../companyOwner'
import { nextTeamProspectRank, type RankableTeamProspect } from '../teamProspectRanking'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { EveryoneRow } from './everyone'
import { candidateFromRoll, rollLicenseWords } from './rollToScreen'

// `team_prospects.license` is newer than some of the generated types this file was written against: one untyped client.
const db = supabase as unknown as SupabaseClient

function failed(error: unknown, what: string): never {
  throw new Error(`Could not ${what}: ${formatErrorMessage(error)}`)
}

/** Their card on the Hiring board, found by the license as the press writes it. Null when there is none. */
export async function readRollCard(row: Pick<EveryoneRow, 'license_class' | 'license_number'>): Promise<{ id: string; status: string } | null> {
  const res = await db.from('team_prospects').select('id, status').eq('license', rollLicenseWords(row)).order('created_at', { ascending: false }).limit(1)
  if (res.error) failed(res.error, 'read the Hiring board')
  return ((res.data ?? []) as { id: string; status: string }[])[0] ?? null
}

/** Make their card, last under Unsorted on Screen. Returns the card as the sheet then reads it. */
export async function addRollToScreen(row: EveryoneRow, userId: string, findLines: readonly string[] = []): Promise<{ id: string; status: string }> {
  const masterUserId = await resolveCompanyOwnerUserId(supabase, userId)
  const ranks = await db.from('team_prospects').select('id, status, rank_order, role_id, created_at').is('role_id', null)
  if (ranks.error) failed(ranks.error, 'read the Hiring board')
  const rank = nextTeamProspectRank((ranks.data ?? []) as RankableTeamProspect[], null)
  const made = await db.from('team_prospects').insert(candidateFromRoll(row, { userId, masterUserId }, rank, findLines)).select('id, status').single()
  if (made.error) failed(made.error, 'add them to Screen')
  return made.data as { id: string; status: string }
}
