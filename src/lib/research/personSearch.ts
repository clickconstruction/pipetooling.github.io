/**
 * People in the header's search (punch list #465, way in 4): a person's name on a permit, typed in the search,
 * opens their page on the People side of Builders. Pure: the read is `loadPeopleForSearch` in `personSearchIo.ts`.
 *
 * The people are the People side's own (`peopleOf`): a name from a line that names a person and a company both.
 * A door is a link, and a person's page already has an address of its own (`personProfileHref`). The doors draw
 * in the builders' group, *Builders on permits*, and pass the builders' gate.
 */
import type { Door } from '../search/doors'
import { peopleOf, type ContactLine } from './builderPeople'
import { canSearchBuilders } from './builderSearch'
import { personProfileHref } from './permitsLink'

/** A person as the search reads them: their key, their name, and how much of them the permits hold. */
export type PersonSearchRow = { key: string; name: string; permits: number; companies: readonly string[]; /** The same companies by their keys, in the same order. */ companyKeys: readonly string[] }

/** The people on the lines as the search keeps them. The company's name is the line's own, so the read needs no other. */
export function personSearchRows(lines: readonly ContactLine[]): PersonSearchRow[] {
  return peopleOf(lines, [], new Map()).map((p) => ({ key: p.key, name: p.name, permits: p.permits, companies: p.companies.map((c) => c.name), companyKeys: p.companies.map((c) => c.key) }))
}

/** The door's muted line: *Permits · People · 11 permits, files for 3 companies*, or the one company by name. */
export function personWhereWords(row: Pick<PersonSearchRow, 'permits' | 'companies'>): string {
  const count = `${row.permits.toLocaleString('en-US')} ${row.permits === 1 ? 'permit' : 'permits'}`
  const filesFor = row.companies.length === 1 ? row.companies[0] : `${row.companies.length} companies`
  return row.companies.length > 0 ? `Permits · People · ${count}, files for ${filesFor}` : `Permits · People · ${count}`
}

/**
 * One door per person, the most permits first. The id is `person:<key>`, so a person and a company that make
 * the same key are two doors. Only the name is matched: *permits* must not find every person.
 */
export function personDoors(rows: ReadonlyArray<PersonSearchRow>): Door[] {
  return [...rows]
    .sort((a, b) => b.permits - a.permits || a.name.localeCompare(b.name))
    .map(
      (r) =>
        ({
          id: `person:${r.key}`,
          kind: 'builder',
          label: r.name,
          where: personWhereWords(r),
          words: [r.name.toLowerCase(), r.key.toLowerCase()],
          to: personProfileHref(r.key),
          gate: (v) => canSearchBuilders(v.role),
        }) satisfies Door,
    )
}
