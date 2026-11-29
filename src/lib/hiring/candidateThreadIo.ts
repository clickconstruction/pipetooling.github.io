/**
 * A candidate's Messages thread from their card on the Hiring board (punch list #450, PR 9). The door,
 * `contact_for_team_prospect` (migration 20261128233000), finds the contact on the candidate's row or makes it from
 * the card's number and address, and answers its id. It is a definer, since nobody signed in inserts a contact, and
 * it holds the office team and the card's own gate in its words. It is not in the generated types until they are
 * made again, so its name goes through `as never`, as `prospectThreadIo.ts` does for a prospect's.
 */
import { supabase } from '../supabase'
import { checkSupabaseError } from '../../utils/errorHandling'

/** Find or start their thread, and answer the contact it hangs off. */
export async function openCandidateThread(teamProspectId: string): Promise<string> {
  const res = await supabase.rpc('contact_for_team_prospect' as never, { p_team_prospect_id: teamProspectId } as never)
  checkSupabaseError(res, 'open their Messages thread')
  return res.data as unknown as string
}
