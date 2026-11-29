// dev-mcp: plan_roll_finds → apply_roll_finds (punch list #454; to-dos/roll-finds/). What a search of public,
// professional sources found about people on the State roll, loaded onto license_roll_finds through the dev-gated
// dev_roll_finds_load(p, p_dry_run). The database does the judging: it lands what is clean and counts what it holds
// (a match by name alone, a person marked do not contact, a license not on the roll, one of our own, a fact already
// there, a second source for one fact, a row it refuses). This file only shapes the call.
//
// Pure: no env reads, no network. Two rules it keeps so a real person's data goes no further than the table:
//   - a row passes with the twelve keys the loader reads and nothing else, so a column a search's file carries beside
//     them (a name, a note) never reaches the database or this server's log;
//   - the log keeps how many rows a call carried and the plan's hash, never a row.

export const ROLL_FINDS_VERBS = ['plan_roll_finds', 'apply_roll_finds'] as const
export type RollFindsVerb = (typeof ROLL_FINDS_VERBS)[number]
export function isRollFindsVerb(name: string): name is RollFindsVerb {
  return (ROLL_FINDS_VERBS as readonly string[]).includes(name)
}

/** The most rows one call carries. dev_roll_finds_load refuses more. */
export const ROLL_FINDS_ROWS_MAX = 500

/** The keys of a row the loader reads, in the order the shape names them. */
export const ROLL_FIND_KEYS = ['roll_id', 'source', 'license_class', 'license_number', 'kind', 'value', 'owner_kind', 'source_url', 'source_kind', 'match_basis', 'found_on', 'found_by'] as const

type Json = Record<string, unknown>

const shape = (verb: string): string =>
  `${verb} needs finds — { rows: [ { roll_id (a license_roll.id) OR license_class + license_number (source is tsbpe when left out), kind (employer | phone | email | place), value, owner_kind (own_company | employer, on a phone or an email and on nothing else), source_url (the page it was read on), source_kind (state_record | permit | company_site | trade_directory | profile | listing | review), match_basis (license_number | same_person_across_classes | city_employer; name_only is counted and held), found_on (YYYY-MM-DD), found_by? } ] (1 to ${ROLL_FINDS_ROWS_MAX}), found_by? (the search's name, for every row that gives none) }. Send a larger file a chunk at a time.`

export type RollFindsInput = { ok: true; p: { rows: Json[] }; target: string } | { ok: false; error: string }

/**
 * The call's `finds` as the payload dev_roll_finds_load takes. A row keeps the loader's keys as trimmed text; any
 * other key is dropped here. Whether a row is clean is the database's to say, row by row, so a bad value is counted
 * as refused in the plan and never fails the whole chunk.
 */
export function rollFindsInput(verb: string, input: Json): RollFindsInput {
  const finds = input.finds && typeof input.finds === 'object' && !Array.isArray(input.finds) ? (input.finds as Json) : null
  if (!finds || !Array.isArray(finds.rows)) return { ok: false, error: shape(verb) }
  const raw = finds.rows as unknown[]
  if (raw.length === 0 || raw.length > ROLL_FINDS_ROWS_MAX) return { ok: false, error: shape(verb) }
  const foundBy = typeof finds.found_by === 'string' ? finds.found_by.trim() : ''
  const rows: Json[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return { ok: false, error: shape(verb) }
    const row: Json = {}
    for (const key of ROLL_FIND_KEYS) {
      const v = (item as Json)[key]
      if (typeof v === 'string' && v.trim() !== '') row[key] = v.trim()
    }
    if (!('found_by' in row) && foundBy) row.found_by = foundBy
    rows.push(row)
  }
  return { ok: true, p: { rows }, target: `${rows.length} ${rows.length === 1 ? 'find' : 'finds'}` }
}

/** What the log keeps of a call: how many rows it carried, and the plan's hash on an apply. Never a row. */
export function rollFindsArgsForLog(name: string, args: Json): Json {
  const finds = args.finds && typeof args.finds === 'object' && !Array.isArray(args.finds) ? (args.finds as Json) : null
  const rows = finds && Array.isArray(finds.rows) ? finds.rows.length : 0
  return {
    finds: { rows: `${rows} (not logged)` },
    ...(name === 'apply_roll_finds' ? { plan_hash: typeof args.plan_hash === 'string' ? args.plan_hash.trim().toLowerCase() : args.plan_hash } : {}),
  }
}
