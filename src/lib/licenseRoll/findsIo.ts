/**
 * State roll finds (punch list #454): the reads and the writes of a person's sheet. A person's finds are read for
 * their license and for their other licenses under the same name and ZIP. The writes are a find's verdict, a do not
 * contact mark set, and one lifted. Nobody signed in inserts or deletes a find: the dev seat's loader does.
 *
 * `license_roll_finds` and `license_roll_no_contact` are newer than the generated types, so this reads through an
 * untyped client.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { formatErrorMessage } from '../../utils/errorHandling'
import type { EveryoneRow } from './everyone'
import { FIND_COLUMNS, NO_CONTACT_COLUMNS, noContactFor, type FindRow, type FindVerdict, type NoContactRow } from './finds'

const db = supabase as unknown as SupabaseClient

function failed(error: unknown, what: string): never {
  throw new Error(`Could not ${what}: ${formatErrorMessage(error)}`)
}

/** What the sheet draws of a person's finds. A failure is answered, never thrown: the sheet still draws the person. */
export type PersonFinds =
  | {
      kind: 'read'
      finds: FindRow[]
      /** Their other rows on the roll, under the same name and ZIP. */
      otherRows: Pick<EveryoneRow, 'id' | 'license_class'>[]
      /** The do not contact mark on them, if any. */
      mark: NoContactRow | null
      /** True when this reader may lift a mark: a master or a dev. */
      mayLift: boolean
    }
  | { kind: 'failed'; why: string }

type RollKey = Pick<EveryoneRow, 'id' | 'source' | 'license_number' | 'name_key'>

export async function readPersonFinds(row: RollKey): Promise<PersonFinds> {
  try {
    const [others, byNumber, byName] = await Promise.all([
      row.name_key ? db.from('license_roll').select('id, license_class').eq('name_key', row.name_key).neq('id', row.id).limit(20) : Promise.resolve({ data: [], error: null }),
      db.from('license_roll_no_contact').select(NO_CONTACT_COLUMNS).eq('source', row.source).eq('license_number', row.license_number).limit(1),
      row.name_key ? db.from('license_roll_no_contact').select(NO_CONTACT_COLUMNS).eq('name_key', row.name_key).limit(5) : Promise.resolve({ data: [], error: null }),
    ])
    if (others.error) throw others.error
    if (byNumber.error) throw byNumber.error
    if (byName.error) throw byName.error
    const otherRows = (others.data ?? []) as Pick<EveryoneRow, 'id' | 'license_class'>[]
    const mark = noContactFor(row, [...((byNumber.data ?? []) as NoContactRow[]), ...((byName.data ?? []) as NoContactRow[])])
    const [finds, may] = await Promise.all([
      db
        .from('license_roll_finds')
        .select(FIND_COLUMNS)
        .in('roll_id', [row.id, ...otherRows.map((r) => r.id)])
        .order('found_on', { ascending: false })
        .limit(200),
      mark ? db.rpc('is_master_or_dev') : Promise.resolve({ data: false, error: null }),
    ])
    if (finds.error) throw finds.error
    if (may.error) throw may.error
    return { kind: 'read', finds: (finds.data ?? []) as FindRow[], otherRows, mark, mayLift: may.data === true }
  } catch (e) {
    return { kind: 'failed', why: formatErrorMessage(e) }
  }
}

/** A find checked, set aside, or its check taken back (null). Who and when are the server's. */
export async function setFindVerdict(findId: string, verdict: FindVerdict | null): Promise<void> {
  const { data, error } = await db.from('license_roll_finds').update({ verdict }).eq('id', findId).select('id')
  if (error) failed(error, 'save the check')
  if (!data || data.length === 0) throw new Error('Could not save the check: the find was not changed.')
}

/** Mark a person do not contact, with why. Who and when are the server's. */
export async function markNoContact(row: Pick<EveryoneRow, 'source' | 'license_class' | 'license_number' | 'name_key'>, shownAs: string, note: string): Promise<void> {
  const { error } = await db
    .from('license_roll_no_contact')
    .insert({ source: row.source, license_class: row.license_class, license_number: row.license_number, name_key: row.name_key, shown_as: shownAs, note })
  if (error) failed(error, 'mark them do not contact')
}

/** Lift a mark. Row security lets only a master's or a dev's delete land. */
export async function liftNoContact(markId: string): Promise<void> {
  const { data, error } = await db.from('license_roll_no_contact').delete().eq('id', markId).select('id')
  if (error) failed(error, 'lift the mark')
  if (!data || data.length === 0) throw new Error('Could not lift the mark: only a master or a dev can.')
}
