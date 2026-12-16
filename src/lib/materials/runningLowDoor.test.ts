import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

vi.mock('../supabase', () => ({ supabase: {} }))

import type { ServerSummary } from './onSiteServerSummary'
import { jobCouldRunLow, jobLowCount, jobLowIsStale, runningLowPart, usedRowsCouldPace, usedSince } from './runningLowDoor'
import { fetchJobLowCount } from './runningLowDoorIo'
import { containerOf, movementOf } from './onSiteStore'

const NOW = new Date('2026-12-09T18:00:00Z')
const ago = (days: number): string => new Date(NOW.getTime() - days * 86_400_000).toISOString()

const boxRow = { id: 'a2', job_id: 'j1', label: 'A2', kind: 'box', where_note: null, description: null, place_id: null, lat: null, lng: null, retired_at: null, created_at: ago(30), label_printed_at: null, pinned_at: null, pinned_by_name: null, pin_accuracy_m: null }
const usedRow = (id: string, quantity: number, at: string, name = 'ZZ test elbow') => ({ id, job_id: 'j1', part_id: null, part_name: name, manufacturer: null, quantity, reason: 'used', from_container_id: 'a2', to_container_id: null, note: null, source: null, item_id: null, by_user_id: null, by_name: 'Mateo', at, take_id: null })
const line = (name: string, onHand: number): ServerSummary['lines'][number] => ({ container_id: 'a2', part_key: `text:${name.toLowerCase()}`, part_id: null, part_name: name, manufacturer: null, on_hand: onHand, cannot_find_since_count: 0, last_touched_at: ago(1), last_touched_by: 'Mateo', last_count_at: null, last_count_by: null, last_count_diff: null })
const summary = (lines: ServerSummary['lines']): ServerSummary => ({ rows: 3, lines, last_counts: [], diffs: [], cannot_find: [], credits: 0 })

/** A line of a part in the parts book: only such a part can carry the office's mark. */
const bookLine = (partId: string, name: string, onHand: number): ServerSummary['lines'][number] => ({ ...line(name, onHand), part_key: `id:${partId}`, part_id: partId })
const noMarks = async () => new Map<string, number>()

const containers = [containerOf(boxRow as unknown as Parameters<typeof containerOf>[0])]
const used = (rows: ReturnType<typeof usedRow>[]) => rows.map((r) => movementOf(r as unknown as Parameters<typeof movementOf>[0]))

describe('the Job Mode card’s part of On this job now', () => {
  it('says how many parts are running low, and nothing at none', () => {
    expect(runningLowPart(1)).toBe('1 part running low')
    expect(runningLowPart(3)).toBe('3 parts running low')
    expect(runningLowPart(0)).toBeNull()
    expect(runningLowPart(null)).toBeNull()
  })

  it('counts the job’s low parts as the Tally lists them', () => {
    // 2 on hand at 3 a week is about 4 days: low. 40 on hand at the same pace is not.
    const rows = used([usedRow('u1', 3, ago(5)), usedRow('u2', 3, ago(1)), usedRow('u3', 3, ago(5), 'ZZ test tee'), usedRow('u4', 3, ago(1), 'ZZ test tee')])
    expect(jobLowCount({ jobId: 'j1', containers, summary: summary([line('ZZ test elbow', 2), line('ZZ test tee', 40)]), used: rows, now: NOW, lowUnderDays: 7 })).toBe(1)
    // A part used down to none has no line and is still low.
    expect(jobLowCount({ jobId: 'j1', containers, summary: summary([line('ZZ test tee', 40)]), used: rows, now: NOW, lowUnderDays: 7 })).toBe(1)
    // Under a wider Settings number a tee with 12 on hand, 28 days at 3 a week, is low too.
    expect(jobLowCount({ jobId: 'j1', containers, summary: summary([line('ZZ test elbow', 2), line('ZZ test tee', 12)]), used: rows, now: NOW, lowUnderDays: 30 })).toBe(2)
  })

  it('counts none when one Used press is all a part has', () => {
    const rows = used([usedRow('u1', 7, ago(1))])
    expect(usedRowsCouldPace(rows)).toBe(false)
    expect(jobLowCount({ jobId: 'j1', containers, summary: summary([line('ZZ test elbow', 1)]), used: rows, now: NOW, lowUnderDays: 7 })).toBe(0)
  })

  it('counts a part at the office’s own mark, with no Used press at all', () => {
    const marks = new Map([['id:p1', 10]])
    expect(jobCouldRunLow([], marks)).toBe(true)
    expect(jobCouldRunLow([], new Map())).toBe(false)
    expect(jobCouldRunLow([], null)).toBe(false)
    // 8 on hand is at or under a mark of 10. 12 is over it.
    expect(jobLowCount({ jobId: 'j1', containers, summary: summary([bookLine('p1', 'ZZ test valve', 8)]), used: [], now: NOW, lowUnderDays: 7, marks })).toBe(1)
    expect(jobLowCount({ jobId: 'j1', containers, summary: summary([bookLine('p1', 'ZZ test valve', 12)]), used: [], now: NOW, lowUnderDays: 7, marks })).toBe(0)
    // The same job with no marks handed in counts none, as before.
    expect(jobLowCount({ jobId: 'j1', containers, summary: summary([bookLine('p1', 'ZZ test valve', 8)]), used: [], now: NOW, lowUnderDays: 7 })).toBe(0)
    // A marked part the job does not hold is not this job's.
    expect(jobLowCount({ jobId: 'j1', containers, summary: summary([line('ZZ test elbow', 1)]), used: [], now: NOW, lowUnderDays: 7, marks })).toBe(0)
    // One low by its pace and one at its mark are two.
    const rows = used([usedRow('u1', 3, ago(5)), usedRow('u2', 3, ago(1))])
    expect(jobLowCount({ jobId: 'j1', containers, summary: summary([line('ZZ test elbow', 2), bookLine('p1', 'ZZ test valve', 8)]), used: rows, now: NOW, lowUnderDays: 7, marks })).toBe(2)
  })

  it('reads the Used rows from two weeks back, and a count again after five minutes', () => {
    expect(usedSince(NOW)).toBe('2026-11-25T18:00:00.000Z')
    expect(jobLowIsStale(null, 1_000_000)).toBe(true)
    expect(jobLowIsStale(1_000_000, 1_000_000 + 4 * 60_000)).toBe(false)
    expect(jobLowIsStale(1_000_000, 1_000_000 + 5 * 60_000)).toBe(true)
  })
})

/** A client that answers each table and the summary from what the test hands it, and counts what was asked. */
function client(answers: { boxes: unknown[]; used: unknown[]; summary: ServerSummary | null }) {
  const asked: string[] = []
  const chain = (table: string, rows: unknown[]) => {
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'is', 'gt', 'order', 'limit']) q[m] = () => q
    q.then = (ok: (v: { data: unknown[]; error: null }) => unknown) => {
      asked.push(table)
      return Promise.resolve({ data: rows, error: null }).then(ok)
    }
    return q
  }
  const db = {
    from: (table: string) => chain(table, table === 'job_containers' ? answers.boxes : answers.used),
    rpc: async (name: string) => {
      asked.push(name)
      return { data: answers.summary, error: null }
    },
  }
  return { db: db as unknown as SupabaseClient, asked }
}

describe('the reads behind it', () => {
  it('stops at the boxes on a job with none', async () => {
    const c = client({ boxes: [], used: [], summary: null })
    expect(await fetchJobLowCount('j1', NOW, c.db, async () => 7, noMarks)).toBe(0)
    expect(c.asked).toEqual(['job_containers'])
  })

  it('stops at the Used rows when no part can have a pace and the office marked none', async () => {
    const c = client({ boxes: [boxRow], used: [usedRow('u1', 7, ago(1))], summary: null })
    expect(await fetchJobLowCount('j1', NOW, c.db, async () => 7, noMarks)).toBe(0)
    expect(c.asked).toEqual(['job_containers', 'job_material_movements'])
  })

  it('reads the job’s lines once a pace is possible, and counts', async () => {
    const c = client({ boxes: [boxRow], used: [usedRow('u1', 3, ago(5)), usedRow('u2', 3, ago(1))], summary: summary([line('ZZ test elbow', 2)]) })
    expect(await fetchJobLowCount('j1', NOW, c.db, async () => 7, noMarks)).toBe(1)
    expect(c.asked).toEqual(['job_containers', 'job_material_movements', 'on_site_job_summary'])
  })

  it('reads the job’s lines when the office marked a part, with no pace possible, and counts the part at its mark', async () => {
    const c = client({ boxes: [boxRow], used: [], summary: summary([bookLine('p1', 'ZZ test valve', 8)]) })
    expect(await fetchJobLowCount('j1', NOW, c.db, async () => 7, async () => new Map([['id:p1', 10]]))).toBe(1)
    expect(c.asked).toEqual(['job_containers', 'job_material_movements', 'on_site_job_summary'])
  })

  it('counts by the pace alone when the marks cannot be read', async () => {
    const lost = async (): Promise<Map<string, number>> => { throw new Error('no signal') }
    const paced = client({ boxes: [boxRow], used: [usedRow('u1', 3, ago(5)), usedRow('u2', 3, ago(1))], summary: summary([line('ZZ test elbow', 2), bookLine('p1', 'ZZ test valve', 8)]) })
    expect(await fetchJobLowCount('j1', NOW, paced.db, async () => 7, lost)).toBe(1)
    const still = client({ boxes: [boxRow], used: [], summary: summary([bookLine('p1', 'ZZ test valve', 8)]) })
    expect(await fetchJobLowCount('j1', NOW, still.db, async () => 7, lost)).toBe(0)
    expect(still.asked).toEqual(['job_containers', 'job_material_movements'])
  })

  it('counts under seven days when the Settings number cannot be read', async () => {
    const c = client({ boxes: [boxRow], used: [usedRow('u1', 3, ago(5)), usedRow('u2', 3, ago(1))], summary: summary([line('ZZ test elbow', 2)]) })
    expect(await fetchJobLowCount('j1', NOW, c.db, async () => { throw new Error('no signal') }, noMarks)).toBe(1)
  })
})
