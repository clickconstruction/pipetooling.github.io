/**
 * Whether a development's secrecy is on: the one read behind the Development window's chip (punch list #439,
 * finding 22). The window draws no **Secrecy on this site** block, so nothing told it. This asks the question the
 * block's own `readLive` asks of a development, and answers yes or no.
 *
 * A file of its own, apart from `siteSecrecyIo.ts`, because that one also reads the Contract library and the address
 * answers, which the window never needs. The database answers a row only to the office and an estimator
 * (`site_secrecy_read`), so any other reader gets no row and no chip.
 */
import { supabase } from '../supabase'
import { secrecyNotThereYet } from './siteSecrecy'

export async function readDevelopmentSecrecyOn(developmentId: string): Promise<boolean> {
  const { data, error } = await supabase.from('site_secrecy').select('id').eq('development_id', developmentId).is('turned_off_at', null).limit(1)
  if (error) {
    if (secrecyNotThereYet(error)) return false
    throw error
  }
  return (data ?? []).length > 0
}
