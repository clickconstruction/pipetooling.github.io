/**
 * Builders in the header's search (punch list #465, step 2's last way in): a company's name on a permit, typed in
 * the search, opens its profile. Pure: the read is `loadBuildersForSearch` in `builderSearchIo.ts`.
 *
 * A door is a link, and a profile already has an address of its own (`builderProfileHref`), so nothing new opens.
 * The search knows the companies only. A person's page is step 4's, and its doors come with it.
 */
import type { Door, DoorViewer } from '../search/doors'
import { isAssistantLike } from '../subcontractorLikeRole'
import { builderName, type BuilderRow } from './permitBuilders'
import { builderProfileHref } from './permitsLink'

/** A builder as the search reads it: its key, what to call it, and how much of it the permits hold. */
export type BuilderSearchRow = { key: string; name: string; permits: number; cities: readonly string[] }

/** The columns the search asks the Builders read for. The read works out the rest and it is left behind. */
export const BUILDER_SEARCH_COLUMNS = 'key, name, sample_contact, permits, cities'

/** Who may open Permits, and so a builder's profile: the office and an estimator. The Permits door's own rule. */
export function canSearchBuilders(role: DoorViewer['role'] | null | undefined): boolean {
  return role === 'dev' || role === 'master_technician' || role === 'estimator' || (role != null && isAssistantLike(role))
}

const list = (parts: readonly string[]): string => (parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`)

/** The rows of the Builders read as the search keeps them. A row with no key is dropped: it has no page to open. */
export function builderSearchRows(rows: ReadonlyArray<Pick<BuilderRow, 'key' | 'name' | 'sample_contact' | 'permits' | 'cities'>>): BuilderSearchRow[] {
  const out: BuilderSearchRow[] = []
  for (const r of rows) {
    const key = (r.key ?? '').trim()
    if (!key) continue
    out.push({ key, name: builderName(r), permits: Number.isFinite(r.permits) ? Math.max(0, Math.floor(r.permits)) : 0, cities: [...(r.cities ?? [])].filter(Boolean).sort() })
  }
  return out
}

/** The door's muted line: *Permits · Builders · 12 permits in Austin and San Antonio*. */
export function builderWhereWords(row: Pick<BuilderSearchRow, 'permits' | 'cities'>): string {
  const count = `${row.permits.toLocaleString('en-US')} ${row.permits === 1 ? 'permit' : 'permits'}`
  return row.cities.length > 0 ? `Permits · Builders · ${count} in ${list(row.cities)}` : `Permits · Builders · ${count}`
}

/**
 * One door per builder, the most permits first, so a tie between two names that match goes to the larger book.
 * The gate is the Permits door's, and the search hands the rows only to a reader who passes it.
 */
export function builderDoors(rows: ReadonlyArray<BuilderSearchRow>): Door[] {
  return [...rows]
    .sort((a, b) => b.permits - a.permits || a.name.localeCompare(b.name))
    .map(
      (r) =>
        ({
          id: `builder:${r.key}`,
          kind: 'builder',
          label: r.name,
          where: builderWhereWords(r),
          // The name and the feed's own key, and nothing every builder shares: *builder* must not find them all.
          words: [r.name.toLowerCase(), r.key.toLowerCase()],
          to: builderProfileHref(r.key),
          gate: (v) => canSearchBuilders(v.role),
        }) satisfies Door,
    )
}
