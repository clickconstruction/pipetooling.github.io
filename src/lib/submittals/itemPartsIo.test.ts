import { describe, expect, it } from 'vitest'
import { partInsertBatches, setLineFactsBatch } from './itemPartsIo'
import type { SubmittalPartInsert } from './itemParts'

const base = (n: number): SubmittalPartInsert => ({ item_id: `i${n}`, bid_id: 'b', sequence_order: n, label: `P${n}` })

describe('partInsertBatches', () => {
  it('a split: the carried part (its key) and the copies (no key) go in separate batches', () => {
    const carried = { ...base(1), procure_key: 'k1', carried_from_part_id: 'p1' }
    const copy = { ...base(2), carried_from_part_id: null }
    const batches = partInsertBatches([carried, copy, { ...copy, item_id: 'i3' }])
    expect(batches).toHaveLength(2)
    expect(batches[0]).toEqual([carried])
    expect(batches[1]?.map((r) => r.item_id)).toEqual(['i2', 'i3'])
  })

  it('a field left undefined counts as left out', () => {
    const batches = partInsertBatches([{ ...base(1), procure_key: undefined }, base(2)])
    expect(batches).toHaveLength(1)
  })

  it('one shape still goes 200 at a time', () => {
    const rows = Array.from({ length: 450 }, (_, i) => base(i))
    expect(partInsertBatches(rows).map((b) => b.length)).toEqual([200, 200, 50])
  })
})

describe('setLineFactsBatch', () => {
  const part = (partKey: string) => ({ itemId: 'row', partKey })
  const whole = { itemId: 'whole', partKey: null }
  const patch = { lead_time_days: 21 }

  function fixture() {
    const parts = ['cap', 'tee', 'elbow'].map((key, index) => ({
      ...base(index), item_id: 'row', id: 'part-' + index, procure_key: key, on_submittal: true, lead_time_days: 4,
    }))
    const writes: { key: string; values: Record<string, unknown> }[] = []
    const fail = new Map<string, 'empty' | 'refused'>()
    const db = {
      from(table: string) {
        return {
          update(values: Record<string, unknown>) {
            const where: Record<string, string> = {}
            return {
              eq(k: string, v: string) { where[k] = v; return this },
              select() {
                const match = parts.find(p => p.item_id === where.item_id && p.procure_key === where.procure_key)
                const key = table === 'bid_submittal_item_parts' ? match?.procure_key : where.id
                if (!key) throw new Error('Missing target')
                writes.push({ key, values })
                if (fail.get(key) === 'refused') return { data: null, error: new Error('Refused ' + key) }
                if (fail.get(key) === 'empty') return { data: [], error: null }
                if (match) Object.assign(match, values)
                return { data: [{ id: match?.id ?? key }], error: null }
              },
            }
          },
          select() {
            return {
              in() { return this }, order() { return this },
              async range() {
                if (fail.get('read') === 'refused') return { data: null, error: { message: 'Read refused' } }
                return { data: fail.has('read') ? [] : parts, error: null }
              },
            }
          },
        }
      },
    }
    return { db: db as unknown as Parameters<typeof setLineFactsBatch>[0], writes, parts, fail }
  }

  it('counts neither an unmatched item nor an unmatched part, and rolls up successful siblings once', async () => {
    const { db, writes, fail } = fixture()
    fail.set('tee', 'empty')
    fail.set('whole', 'empty')
    const results = await setLineFactsBatch(db, [part('cap'), part('tee'), whole, part('elbow')], patch)
    expect(results.map(r => !!r.error)).toEqual([false, true, true, false])
    expect(writes.map(w => w.key)).toEqual(['cap', 'tee', 'whole', 'elbow', 'row'])
    expect(writes[4]?.values).toMatchObject({ submitted_label: 'P0 + P1 + P2', lead_time_days: 21 })
  })

  it.each(['empty read', 'failed read', 'unmatched summary', 'refused summary'])('retries the summary alone after %s', async failure => {
    const { db, writes, parts, fail } = fixture()
    const read = failure.endsWith('read')
    fail.set(read ? 'read' : 'row', failure === 'empty read' || failure === 'unmatched summary' ? 'empty' : 'refused')
    const results = await setLineFactsBatch(db, [part('cap'), whole], patch)
    expect(results.map(r => [!!r.error, !!r.rollupOnly])).toEqual([[true, true], [false, false]])
    expect(writes.map(w => w.key)).toEqual(read ? ['cap', 'whole'] : ['cap', 'whole', 'row'])

    fail.clear()
    parts[1]!.lead_time_days = 42
    const before = writes.length
    const retried = await setLineFactsBatch(db, [{ ...part('cap'), rollupOnly: true }], patch)
    expect(retried[0]?.error).toBeUndefined()
    expect(writes.slice(before)).toEqual([{ key: 'row', values: expect.objectContaining({ lead_time_days: 42 }) }])
  })
})
