/**
 * A company's profile: *Also files for 2 other companies* under a person who files its permits (punch list
 * #465, step 4). The profile lists the people its permits name. A person who files for other companies too
 * gets one line under their name, and the line opens the person's page, where every company is a row.
 *
 * The people are the People side's own, read once a session for the header's search (`loadPeopleForSearch`),
 * so a person is found by the same key here, there and on their page. No React, no Supabase.
 */
import { nameKey } from '../../../supabase/functions/_shared/permitLookup'
import { pluralNoun } from '../batchWords'
import { val } from '../valuesInPlace'
import type { PersonSearchRow } from './personSearch'

export type AlsoFiles = {
  /** The person's key, for their page. */
  key: string
  /** How many companies they file for beside this one. Never zero. */
  others: number
}

/**
 * Who a filer on a company's permits also files for. Null when the person is not on the People side, and
 * when this company is the only one they file for.
 */
export function alsoFilesFor(filerName: string, companyKey: string, people: ReadonlyArray<Pick<PersonSearchRow, 'key' | 'companyKeys'>>): AlsoFiles | null {
  const key = nameKey(filerName)
  if (!key) return null
  const person = people.find((p) => p.key === key)
  if (!person) return null
  const others = person.companyKeys.filter((k) => k !== companyKey).length
  return others > 0 ? { key: person.key, others } : null
}

/** "Also files for 2 other companies". The count is a value. */
export function alsoFilesWords(others: number): string {
  return `Also files for ${val('others', others.toLocaleString('en-US'))} other ${pluralNoun(['company', 'companies'], others)}`
}
