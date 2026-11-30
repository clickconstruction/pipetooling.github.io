/**
 * The read and the write behind the company's two values on a secrecy paper (punch list #457, step 2): two rows of
 * `app_settings`. The rules and the words are `companyPaperValues.ts`. No kernel logic here.
 *
 * Everyone signed in reads `app_settings`. The owner and a dev write these two keys
 * (`20261130170707_secrecy_company_paper_values.sql`); before that migration is pushed only a dev's save lands, and
 * the owner's is refused with the policy's own words.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { companyPaperSettingKeys, companyPaperValueToSave, companyPaperValuesFromRows, type CompanyPaperValueKey, type CompanyPaperValues } from './companyPaperValues'

export interface CompanyPaperValuesIo {
  read(): Promise<CompanyPaperValues>
  /** Saves one value, an empty one clearing it, and answers both as the database now holds them. */
  save(key: CompanyPaperValueKey, value: string): Promise<CompanyPaperValues>
}

async function read(): Promise<CompanyPaperValues> {
  const rows = await withSupabaseRetry(async () => await supabase.from('app_settings').select('key, value_text').in('key', companyPaperSettingKeys()), 'read the company’s values for a secrecy paper')
  return companyPaperValuesFromRows(rows)
}

export const supabaseCompanyPaperValuesIo: CompanyPaperValuesIo = {
  read,
  async save(key, value) {
    const { error } = await supabase.from('app_settings').upsert(companyPaperValueToSave(key, value), { onConflict: 'key' })
    if (error) throw error
    return read()
  },
}
