import { describe, it, expect, vi } from 'vitest'
import { seed } from './board'
import { bidTabs, tabKey, tabPath, tabFromKey } from './tabs'
import { columns, sampleTarget, initialVersion } from './worksheet'
import { localClient, seedTables, type Tables } from './previewDb'

type Row = Record<string, unknown>
interface Query extends PromiseLike<{ data: Row[]; error: unknown }> {
  select(): Query
  update(data: Row): Query
  insert(data: Row): Query
  delete(): Query
  eq(key: string, value: unknown): Query
}
function from(tables: Tables, table: string, notify = () => {}) {
  return localClient(tables, notify).from(table) as unknown as Query
}
const sample = () => sampleTarget(seed().bids[0]!)

describe('native Bids preview', () => {
  it('routes every dropdown item to the same bid and excludes page navigation', () => {
    expect(bidTabs.map(tabKey)).toEqual([
      'counts',
      'takeoffs',
      'labor',
      'pricing',
      'cover-letter',
      'submittals',
      'rfi',
      'change-order',
      'lien-release',
    ])
    for (const tab of bidTabs) {
      const url = new URL(tabPath(tab, 'sample-id'), 'http://localhost')
      expect(url.pathname).toBe('/bids')
      expect(url.searchParams.get('bidId')).toBe('sample-id')
      expect(tabFromKey(url.searchParams.get('tab'))).toBe(tab)
    }
    expect(tabFromKey('bid-board')).toBeUndefined()
    expect(tabFromKey(null)).toBeUndefined()
  })
  it('opens Plans and all five editors without changing the existing progress signals', () => {
    expect(
      columns.flatMap((c) =>
        c.tool ? [c.tool === 'Plans' ? 'plans' : tabKey(c.tool)] : [],
      ),
    ).toEqual([
      'plans',
      'counts',
      'takeoffs',
      'labor',
      'pricing',
      'cover-letter',
    ])
    expect(columns.map((c) => c.index)).toEqual([0, 1, 2, -1, 3, -1, 4])
    const target = sample()
    const unpriced = structuredClone(target.sheets[0]!)
    unpriced.books = []
    target.sheets.unshift(
      { label: 'Empty', counts: [], parts: [], books: [] },
      unpriced,
    )
    expect(initialVersion(target, 'Labor')).toBe(1)
    expect(initialVersion(target, 'Cover Letter')).toBe(2)
  })
  it('keeps labor, letter wording and schedules local to each bid', async () => {
    const tables = seedTables(sample(), 0)
    const bid_id = tables.bids![0]!.id
    await from(tables, 'bids')
      .update({ cover_letter_inclusions: 'Test scope' })
      .eq('id', bid_id)
    await from(tables, 'cost_estimates')
      .update({ labor_rate: 71 })
      .eq('bid_id', bid_id)
    expect(
      (
        await from(tables, 'bid_payment_schedule_rows').insert({
          bid_id,
          percent: 25,
        })
      ).error,
    ).toBeNull()
    expect(
      (await from(tables, 'bids').select()).data[0]!.cover_letter_inclusions,
    ).toBe('Test scope')
    expect(
      (await from(tables, 'cost_estimates').select()).data[0]!.labor_rate,
    ).toBe(71)
    const fresh = seedTables(sample(), 0)
    expect(fresh.bids![0]!.cover_letter_inclusions).toBeUndefined()
    expect(fresh.cost_estimates![0]!.labor_rate).toBeNull()
    expect(fresh.bid_payment_schedule_rows).toBeUndefined()
  })
  it('opens the version with data, preserving the selected bid and price book', () => {
    const target = sample()
    target.sheets.unshift({ label: 'Base', counts: [], parts: [], books: [] })
    const selected = initialVersion(target, 'Takeoffs')
    expect(selected).toBe(1)
    const tables = seedTables(target, selected)
    const bid = tables.bids![0]!
    expect(tables.service_types![0]).toMatchObject({
      name: 'Plumbing',
      billing_only: false,
    })
    expect(bid.project_name).toBe(target.name)
    expect(bid.selected_bid_version_id).toBe(tables.bid_versions![1]!.id)
    expect(bid.selected_price_book_version_id).toBe(
      tables.price_book_versions![0]!.id,
    )
    expect(tables.bids_count_rows![1]!.bid_version_id).toBe(
      bid.selected_bid_version_id,
    )
  })
  it('keeps edits in the local copy across mounts and refuses unrelated writes', async () => {
    const original = sample()
    const tables = seedTables(original, 0)
    const track = vi.fn()
    const table = 'bids_count_rows'
    const key = tables[table]![1]!.id
    await from(tables, table, track).update({ count: 12 }).eq('id', key)
    const result = await from(tables, table).select().eq('id', key)
    expect(result.data[0]!.count).toBe(12)
    expect(original.sheets[0]!.counts[1]!.qty).toBe(6)
    expect(
      (await from(tables, 'users', track).insert({ name: 'Someone' })).error,
    ).toBeTruthy()
    expect(tables.users).toHaveLength(1)
    expect(track).toHaveBeenCalledTimes(1)
  })
  it('duplicates a price with new entries linked to the original counts', async () => {
    const tables = seedTables(sample(), 0)
    const original = tables.bid_pricing_assignments![0]!
    await localClient(tables, () => {}).rpc('clone_price_book_version_to_bid', {
      p_bid_id: original.bid_id,
      p_source_version_id: original.price_book_version_id,
      p_name: 'Alternate price',
    })
    const price = tables.price_book_versions![1]!
    const assigned = tables.bid_pricing_assignments!.find(
      (a) => a.price_book_version_id === price.id,
    )!
    expect(assigned.count_row_id).toBe(original.count_row_id)
    expect(assigned.price_book_entry_id).not.toBe(original.price_book_entry_id)
    expect(
      tables.price_book_entries!.find(
        (e) => e.id === assigned.price_book_entry_id,
      )!.version_id,
    ).toBe(price.id)
  })
  it('copies each price scenario, remaps references, and isolates subsequent deletes', async () => {
    const target = sample()
    const books = target.sheets[0]!.books
    books.push({ ...structuredClone(books[0]!), name: 'Second book' })
    const tables = seedTables(target, 0)
    const db = localClient(tables, () => {})
    const bid = tables.bids![0]!
    const args = {
      p_bid_id: bid.id,
      p_current_name: 'Original',
      p_new_name: 'Option',
      p_clone_pricing: true,
      p_pricing_source_version_id: tables.price_book_versions![1]!.id,
    }
    await db.rpc('split_bid_into_versions', args)
    const version = tables.bid_versions![1]!
    const booksForCopy = tables.price_book_versions!.filter(
      (b) => b.bid_version_id === version.id,
    )
    expect(booksForCopy).toHaveLength(2)
    expect(version.starred_price_book_version_id).toBe(booksForCopy[1]!.id)
    const copy = tables.bids_count_rows!.find(
      (c) => c.bid_version_id === version.id && c.fixture === 'Lavatory',
    )!
    const assignments = tables.bid_pricing_assignments!.filter(
      (a) => a.count_row_id === copy.id,
    )
    expect(assignments).toHaveLength(2)
    for (const a of assignments)
      expect(tables.price_book_entries).toContainEqual(
        expect.objectContaining({
          id: a.price_book_entry_id,
          version_id: a.price_book_version_id,
          total_price: 348,
        }),
      )
    const links = () =>
      tables.bids_takeoff_rough_part_lines!.filter(
        (p) => p.count_row_id === copy.id,
      )
    expect(links()).toHaveLength(1)
    await from(tables, 'bids_count_rows').delete().eq('id', copy.id)
    expect(links()).toHaveLength(0)
    expect(
      tables.bid_pricing_assignments!.some((r) => r.count_row_id === copy.id),
    ).toBe(false)
    expect(tables.bids_takeoff_rough_part_lines![1]!.count_row_id).toBe(
      tables.bids_count_rows![1]!.id,
    )
    await db.rpc('create_bid_version', {
      p_bid_id: bid.id,
      p_source_bid_version_id: version.id,
      p_name: 'Unpriced',
      p_clone_pricing: false,
    })
    expect(tables.bid_versions).toHaveLength(3)
    expect(tables.price_book_versions).toHaveLength(4)
  })
})
