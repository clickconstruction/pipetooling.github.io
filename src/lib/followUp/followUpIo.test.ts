import { describe, expect, it, vi } from 'vitest'
import { DatabaseError } from '../../utils/errorHandling'
import { pressProblem, QUEUE_READ_RETRY, recordsOfContacts, supabaseFollowUpIo } from './followUpIo'

/** A client that records each query's table, columns and filters, and each call's name and arguments. */
type FailedRead = { data: null; error: { message: string; code?: string }; status: number }
/** What a read of a table answers on its nth ask (from 1): a failure, or nothing for the table's rows. `throw` rejects instead. */
type ReadFault = (table: string, nth: number) => FailedRead | { throw: unknown } | null

function fakeClient(data: Record<string, unknown[]> = {}, rpcResult: { data?: unknown; error?: { message: string; code: string } } = {}, fault: ReadFault = () => null) {
  const queries: Array<{ table: string; select: string; filters: string[] }> = []
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = []
  const asked = new Map<string, number>()
  const builder = (table: string) => {
    const q = { table, select: '', filters: [] as string[] }
    queries.push(q)
    const chain = {
      select(cols: string) {
        q.select = cols
        return chain
      },
      eq(col: string, v: unknown) {
        q.filters.push(`${col}=${String(v)}`)
        return chain
      },
      in(col: string, v: unknown[]) {
        q.filters.push(`${col} in ${v.join(',')}`)
        return chain
      },
      or(expr: string) {
        q.filters.push(`or ${expr}`)
        return chain
      },
      is(col: string, v: unknown) {
        q.filters.push(`${col} is ${String(v)}`)
        return chain
      },
      gte(col: string, v: unknown) {
        q.filters.push(`${col} gte ${String(v)}`)
        return chain
      },
      order() {
        return chain
      },
      limit() {
        return chain
      },
      then(resolve: (r: { data: unknown[] | null; error: FailedRead['error'] | null; status: number }) => unknown, reject?: (e: unknown) => unknown) {
        // A read is one ask of its table and its columns: the queue reads `messages` three ways at once.
        const key = `${table} ${q.select} ${q.filters.join(' ')}`
        const nth = (asked.get(key) ?? 0) + 1
        asked.set(key, nth)
        const bad = fault(table, nth)
        if (bad && 'throw' in bad) return Promise.reject(bad.throw).then(resolve, reject)
        return Promise.resolve(bad ?? { data: data[table] ?? [], error: null, status: 200 }).then(resolve)
      },
    }
    return chain
  }
  const client = {
    from: (table: string) => builder(table),
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args })
      return rpcResult.error ? { data: null, error: rpcResult.error, status: 400 } : { data: rpcResult.data ?? null, error: null, status: 200 }
    },
  }
  return { client, queries, calls }
}

describe('loadQueue', () => {
  it('reads only what the queue needs, each with its filter', async () => {
    const { client, queries } = fakeClient()
    const rows = await supabaseFollowUpIo(client).loadQueue('2026-10-02')
    expect(queries.map((q) => [q.table, q.filters])).toEqual([
      ['contacts', []],
      ['contact_channels', []],
      ['messages', ['direction=in', 'contact.state in waiting,snoozed']],
      ['messages', ['channel=note', 'or back_on.not.is.null,back_words.not.is.null']],
      // The app's own texts back to the open people (v2.6012): the New lane's quiet line.
      ['messages', ['auto=true', 'contact.state in waiting,snoozed']],
      ['message_promises', ['or state.eq.offered,and(state.eq.written,day.gte.2026-10-02)']],
      ['contact_owed', ['done_at is null']],
      ['contact_jobs', ['contact.state in waiting,snoozed']],
      // The calls to make (v2.5596).
      ['call_tasks', ['done_at is null']],
      // The notices set aside this week (v2.6231), the fold under New.
      ['email_set_aside', ['put_back_at is null', expect.stringMatching(/^at gte 20/)]],
    ])
    expect(queries[0]!.select).toContain('state, snoozed_until, has_user_id, has_since, has_how')
    // R0's four kinds point at their records, and a lead's prospect is embedded. Follow up never holds a supply house
    // or a candidate, so their records are not read here.
    expect(queries[0]!.select).toContain('prospect_id, supply_house_id, supply_house_contact_id, team_prospect_id')
    expect(queries[0]!.select).toContain('prospect:prospects(id, contact_name, company_name)')
    expect(queries[0]!.select).not.toMatch(/supply_houses\(|supply_house_contacts\(|team_prospects\(/)
    expect(queries[2]!.select).toContain('contact:contacts!inner(state)')
    // The New lane's: each line's box, who tied it and whether the app sent it, and the open people's jobs.
    expect(queries[2]!.select).toContain('mailbox, tied_by, auto')
    expect(queries[4]!.select).toContain('contact:contacts!inner(state)')
    expect(queries[7]!.select).toContain('contact:contacts!inner(state)')
    expect(rows).toMatchObject({ contacts: [], messages: [], heard: [], owed: [], jobs: [], jobStates: { bids: [], projects: [], pipeline: [] } })
  })

  it('reads the open people’s jobs’ states, only for the jobs they have', async () => {
    const jobs = [
      { contact_id: 'c1', bid_id: null, project_id: 'p1', jobs_ledger_id: null, is_default: true, created_at: '2026-10-01T00:00:00.000Z' },
      { contact_id: 'c1', bid_id: null, project_id: null, jobs_ledger_id: 'j1', is_default: false, created_at: '2026-10-02T00:00:00.000Z' },
    ]
    const { client, queries } = fakeClient({ contact_jobs: jobs, gc_projects: [{ project_id: 'p1', stage: 'building', lost_on: null }], jobs_ledger: [{ id: 'j1', status: 'paid' }] })
    const rows = await supabaseFollowUpIo(client).loadQueue('2026-10-02')
    // After the eight queue reads, the calls' (v2.5596) and the set-aside's (v2.6231), the two job-state reads.
    expect(queries.slice(10).map((q) => [q.table, q.select, q.filters])).toEqual([
      ['gc_projects', 'project_id, stage, lost_on', ['project_id in p1']],
      ['jobs_ledger', 'id, status', ['id in j1']],
    ])
    expect(rows.jobStates).toEqual({ bids: [], projects: [{ project_id: 'p1', stage: 'building', lost_on: null }], pipeline: [{ id: 'j1', status: 'paid' }] })
  })

  it('keeps a line read by both queries once', async () => {
    const both = { id: 'm1', contact_id: 'c1', channel: 'note', direction: 'team', at: '2026-10-02T14:00:00.000Z', body: 'x', who_text: '' }
    const { client } = fakeClient({ messages: [both] })
    expect((await supabaseFollowUpIo(client).loadQueue('2026-10-02')).messages).toHaveLength(1)
  })

  it('gathers the records the contacts’ embedded rows name, once each', () => {
    const hillside = { id: 'gc-1', name: 'Hillside Excavation', contact_name: 'Greg Paulk', trades: ['Sitework'] }
    const records = recordsOfContacts([
      { company: hillside, customer: null, person: null, gc_person: null, roster: null },
      { company: null, customer: null, person: null, gc_person: { id: 'gcp-1', company_id: 'gc-1', name: 'Dana Paulk', company: hillside }, roster: null },
      { company: null, customer: null, person: { id: 'ccp-1', customer_id: 'cust-1', name: 'Dr. Priya Raman', customer: { id: 'cust-1', name: 'Helotes Dental Office' } }, gc_person: null, roster: { id: 'p-1', name: null } },
      { company: null, customer: null, person: null, gc_person: null, roster: null, prospect: { id: 'pr-kevin', contact_name: 'Kevin Alvarez', company_name: null } },
      // A lead whose prospect the signed-in person may not read: the embed is null, and nothing is gathered.
      { company: null, customer: null, person: null, gc_person: null, roster: null, prospect: null },
    ] as never)
    expect(records).toEqual({
      customers: [{ id: 'cust-1', name: 'Helotes Dental Office' }],
      customerContactPersons: [{ id: 'ccp-1', customer_id: 'cust-1', name: 'Dr. Priya Raman' }],
      gcCompanies: [{ id: 'gc-1', name: 'Hillside Excavation', contact_name: 'Greg Paulk', trades: ['Sitework'] }],
      gcCompanyPeople: [{ id: 'gcp-1', company_id: 'gc-1', name: 'Dana Paulk' }],
      people: [{ id: 'p-1', name: '' }],
      prospects: [{ id: 'pr-kevin', contact_name: 'Kevin Alvarez', company_name: null }],
    })
  })
})

describe('loadQueue tries a read again when it is safe to (finding 333)', () => {
  /** The same tries with no wait and no console line, so a test takes no second. */
  const quick = { retry: { ...QUEUE_READ_RETRY, initialDelay: 1, logRetries: false } }
  const lockLost = (words: string): FailedRead => ({ data: null, error: { message: `AbortError: ${words}` }, status: 0 })
  const SAFARI = 'Lock was stolen by another request'
  const CHROME = "Lock broken by another request with the 'steal' option."
  const greg = [{ id: 'greg', kind: 'trade', state: 'waiting' }]
  const asksOf = (queries: Array<{ table: string }>, table: string) => queries.filter((q) => q.table === table).length

  it('two tries after the first, a beat apart: a lost signal says so about a second later than it did', () => {
    expect(QUEUE_READ_RETRY).toEqual({ maxRetries: 2, initialDelay: 500 })
  })

  it.each([
    ['Safari', SAFARI],
    ['Chrome', CHROME],
  ])('a read that loses the sign-in lock once is sent again and the queue lands, in %s’s words', async (_browser, words) => {
    const { client, queries } = fakeClient({ contacts: greg }, {}, (table, nth) => (table === 'contact_owed' && nth === 1 ? lockLost(words) : null))
    const rows = await supabaseFollowUpIo(client, quick).loadQueue('2026-10-02')
    expect(rows.contacts).toHaveLength(1)
    // Only the read that lost the lock was sent again.
    expect(asksOf(queries, 'contact_owed')).toBe(2)
    expect(asksOf(queries, 'contacts')).toBe(1)
    expect(asksOf(queries, 'contact_channels')).toBe(1)
  })

  it('a lock lost by a read that throws is sent again too', async () => {
    const thrown = Object.assign(new Error(SAFARI), { name: 'AbortError' })
    const { client, queries } = fakeClient({ contacts: greg }, {}, (table, nth) => (table === 'contacts' && nth === 1 ? { throw: thrown } : null))
    expect((await supabaseFollowUpIo(client, quick).loadQueue('2026-10-02')).contacts).toHaveLength(1)
    expect(asksOf(queries, 'contacts')).toBe(2)
  })

  it('several reads that lose it at once are each sent again', async () => {
    const lost = new Set(['contacts', 'contact_channels', 'message_promises'])
    const { client, queries } = fakeClient({ contacts: greg }, {}, (table, nth) => (lost.has(table) && nth === 1 ? lockLost(SAFARI) : null))
    expect((await supabaseFollowUpIo(client, quick).loadQueue('2026-10-02')).contacts).toHaveLength(1)
    for (const table of lost) expect(asksOf(queries, table)).toBe(2)
  })

  it('the states of their jobs are tried again the same way', async () => {
    const jobs = { contact_jobs: [{ contact_id: 'greg', bid_id: 'bid-1', project_id: null, jobs_ledger_id: null }], bids: [{ id: 'bid-1', outcome: 'lost' }] }
    const { client, queries } = fakeClient(jobs, {}, (table, nth) => (table === 'bids' && nth === 1 ? lockLost(SAFARI) : null))
    const rows = await supabaseFollowUpIo(client, quick).loadQueue('2026-10-02')
    expect(rows.jobStates?.bids).toEqual([{ id: 'bid-1', outcome: 'lost' }])
    expect(asksOf(queries, 'bids')).toBe(2)
  })

  it('a lock lost on every try gives up after its tries, with the words it always had', async () => {
    const { client, queries } = fakeClient({}, {}, (table) => (table === 'contacts' ? lockLost(SAFARI) : null))
    const failed = await supabaseFollowUpIo(client, quick).loadQueue('2026-10-02').then(
      () => null,
      (e: unknown) => e,
    )
    expect(failed).toBeInstanceOf(DatabaseError)
    expect(asksOf(queries, 'contacts')).toBe(1 + QUEUE_READ_RETRY.maxRetries!)
    expect(pressProblem(failed)).toBe('The app was busy renewing your sign-in, so this did not load. Try again.')
  })

  it('a refusal is never sent again, and it throws what it threw before', async () => {
    const refused: FailedRead = { data: null, error: { message: 'permission denied for table contacts', code: '42501' }, status: 403 }
    const { client, queries } = fakeClient({}, {}, (table) => (table === 'contacts' ? refused : null))
    const failed = await supabaseFollowUpIo(client, quick).loadQueue('2026-10-02').then(
      () => null,
      (e: unknown) => e,
    )
    expect(failed).toBeInstanceOf(DatabaseError)
    expect((failed as DatabaseError).code).toBe('42501')
    expect((failed as DatabaseError).operationName).toBe('load the people Follow up reads')
    expect(asksOf(queries, 'contacts')).toBe(1)
  })

  it('a statement that timed out is not sent again: the same heavy read would only pile on', async () => {
    const timedOut: FailedRead = { data: null, error: { message: 'canceling statement due to statement timeout', code: '57014' }, status: 500 }
    const { client, queries } = fakeClient({}, {}, (table) => (table === 'messages' ? timedOut : null))
    await expect(supabaseFollowUpIo(client, quick).loadQueue('2026-10-02')).rejects.toBeInstanceOf(DatabaseError)
    // Three reads of `messages`, each asked once.
    expect(asksOf(queries, 'messages')).toBe(3)
  })

  it('when two reads fail for good, the first in the queue’s own order is the one it says, as before', async () => {
    const refused = (what: string): FailedRead => ({ data: null, error: { message: `permission denied for table ${what}`, code: '42501' }, status: 403 })
    const { client } = fakeClient({}, {}, (table) => (table === 'contact_owed' || table === 'contact_channels' ? refused(table) : null))
    const failed = await supabaseFollowUpIo(client, quick).loadQueue('2026-10-02').then(
      () => null,
      (e: unknown) => e,
    )
    expect((failed as DatabaseError).operationName).toBe('load their numbers and addresses')
  })
})

describe('the presses', () => {
  it('call the migration’s functions with their arguments', async () => {
    const { client, calls } = fakeClient({}, { data: 'id-1' })
    const io = supabaseFollowUpIo(client)
    await io.takeIt('c1')
    await io.handTo('c1', null)
    await io.setState('c1', 'snoozed')
    await io.markOwed('c1', 'the start date', { ymd: '2026-10-05', words: null })
    await io.markOwed('c1', 'the start date', { ymd: null, words: 'after the award' })
    await io.owedDone('c1', 'Told her.', { kind: 'project', id: 'p1' })
    await io.owedSentDone('c1', 'm9')
    await io.writeDown('m1', 'start')
    await io.writeDown('m2', null)
    await io.readQuestion('m3', 'asked')
    await io.addNote('c1', 'Call her Monday.', null, { ymd: '2026-10-05', words: null })
    await io.logCall('c1', 'Thursday works', { kind: 'project', id: 'p1' }, { ymd: '2026-10-23', words: null })
    await io.logCall('c1', 'call me next week', null, { ymd: null, words: 'next week' })
    await io.setBackDay('n1', null)
    await io.backDone('n1')
    await io.highlight('m1', 'detention pond')
    await io.unhighlight('h1')
    await io.putBack('s1')
    expect(calls).toEqual([
      { fn: 'take_it', args: { p_contact_id: 'c1' } },
      { fn: 'hand_to', args: { p_contact_id: 'c1', p_user_id: null } },
      { fn: 'set_state', args: { p_contact_id: 'c1', p_state: 'snoozed' } },
      { fn: 'mark_owed', args: { p_contact_id: 'c1', p_what: 'the start date', p_by_day: '2026-10-05', p_by_words: null } },
      { fn: 'mark_owed', args: { p_contact_id: 'c1', p_what: 'the start date', p_by_day: null, p_by_words: 'after the award' } },
      { fn: 'owed_done', args: { p_contact_id: 'c1', p_note: 'Told her.', p_job_kind: 'project', p_job_id: 'p1' } },
      { fn: 'owed_sent_done', args: { p_contact_id: 'c1', p_message_id: 'm9' } },
      { fn: 'write_down', args: { p_message_id: 'm1', p_kind: 'start', p_writes: null } },
      { fn: 'write_down', args: { p_message_id: 'm2', p_kind: null, p_writes: null } },
      { fn: 'read_question', args: { p_message_id: 'm3', p_state: 'asked' } },
      { fn: 'add_note', args: { p_contact_id: 'c1', p_body: 'Call her Monday.', p_job_kind: null, p_job_id: null, p_back_on: '2026-10-05', p_back_words: null } },
      { fn: 'log_call', args: { p_contact_id: 'c1', p_said: 'Thursday works', p_job_kind: 'project', p_job_id: 'p1', p_day: '2026-10-23', p_day_words: null } },
      { fn: 'log_call', args: { p_contact_id: 'c1', p_said: 'call me next week', p_job_kind: null, p_job_id: null, p_day: null, p_day_words: 'next week' } },
      { fn: 'set_back_day', args: { p_note_id: 'n1', p_on: null, p_words: null } },
      { fn: 'back_done', args: { p_note_id: 'n1' } },
      { fn: 'highlight', args: { p_message_id: 'm1', p_text: 'detention pond' } },
      { fn: 'unhighlight', args: { p_highlight_id: 'h1' } },
      { fn: 'email_put_back', args: { p_id: 's1' } },
    ])
  })

  it('reads the badge as a number', async () => {
    expect(await supabaseFollowUpIo(fakeClient({}, { data: 4 }).client).count()).toBe(4)
    expect(await supabaseFollowUpIo(fakeClient({}, { data: null }).client).count()).toBe(0)
  })

  it('rejects with the press’s own words, which the office reads as they are', async () => {
    const { client } = fakeClient({}, { error: { message: 'Write the note first.', code: 'P0001' } })
    const refused = await supabaseFollowUpIo(client).addNote('c1', ' ', null, null).catch((e: unknown) => e)
    expect(pressProblem(refused)).toBe('Write the note first.')
  })
})

describe('pressProblem', () => {
  const refusal = (code: string, words: string) => new DatabaseError(`Failed to x: ${words}`, code, null, { serverMessage: words, operationName: 'take a conversation' })

  it('says a press’s refusal in its own words, a training account’s and a twin’s included', () => {
    expect(pressProblem(refusal('P0001', 'That conversation is not there.'))).toBe('That conversation is not there.')
    expect(pressProblem(refusal('42501', 'A training account cannot take a conversation.'))).toBe('A training account cannot take a conversation.')
    expect(pressProblem(refusal('42501', 'Only the office team can take a conversation.'))).toBe('Only the office team can take a conversation.')
    // Quick replies (#5457) say it as "Only the office can …".
    expect(pressProblem(refusal('42501', 'Only the office can save a quick reply.'))).toBe('Only the office can save a quick reply.')
  })

  it('leaves a policy’s refusal and anything else to the house’s words', () => {
    expect(pressProblem(refusal('42501', 'new row violates row-level security policy for table "messages"'))).toBe("You don't have permission to take a conversation.")
    expect(pressProblem(new Error('boom'))).toBe('boom')
  })
})

describe('a hand-off pings the person (v2.6228)', () => {
  it('calls messages-notify with the conversation after hand_to, never for a put-back, and stands when the push fails', async () => {
    const { client, calls } = fakeClient({}, { data: null })
    const invoke = vi.fn(async () => ({ data: { success: true }, error: null }))
    ;(client as unknown as { functions: unknown }).functions = { invoke }
    const io = supabaseFollowUpIo(client)
    await io.handTo('c1', 'u-wendi')
    await Promise.resolve()
    expect(calls.map((c) => c.fn)).toContain('hand_to')
    expect(invoke).toHaveBeenCalledWith('messages-notify', { body: { handed: { contact_id: 'c1' } } })
    await io.handTo('c1', null)
    await Promise.resolve()
    expect(invoke).toHaveBeenCalledTimes(1)
    ;(client as unknown as { functions: unknown }).functions = { invoke: vi.fn(async () => Promise.reject(new Error('no push'))) }
    await expect(io.handTo('c1', 'u-rosa')).resolves.toBeUndefined()
  })

  it('a client with no functions door hands on and pings nobody', async () => {
    const { client } = fakeClient({}, { data: null })
    await expect(supabaseFollowUpIo(client).handTo('c1', 'u-wendi')).resolves.toBeUndefined()
  })
})
