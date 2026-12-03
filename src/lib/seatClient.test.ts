import { describe, expect, it } from 'vitest'
// @ts-expect-error — the client runs on bare Node before any install, so it is plain JS with no types
import * as seat from '../../scripts/seat.mjs'
import source from '../../scripts/seat.mjs?raw'

/**
 * scripts/seat.mjs is the dev seat's command line (punch list #478, steps 3 to 5): reads, help, plans and writes,
 * through the seat's own JSON-RPC and its own key. These pin the rules the card gives it. The first word is
 * the kind and the seat itself says each verb's kind. A key on the command line is refused. A plan is a dry
 * run and a file. A write takes that file and nothing else.
 * The whole command is run here against a made-up seat, with no network, no disk and no key of anyone's.
 */

type Tool = { name: string; description: string; inputSchema: Record<string, unknown>; _meta?: { kind?: string } }

const TOOLS: Tool[] = [
  {
    name: 'find_job',
    description: "Find jobs by number, name or address. Returns ids with the label the app shows.",
    inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
    _meta: { kind: 'read' },
  },
  {
    name: 'read_rows',
    description: 'Read rows of a table or view as yourself.',
    inputSchema: {
      type: 'object',
      properties: {
        table: { type: 'string', description: 'Exact table or view name' },
        select: { type: 'string' },
        filters: { type: 'array', items: { type: 'object' } },
        order: { type: 'array', items: { type: 'object' } },
        limit: { type: 'number', description: '1 to 200' },
      },
      required: ['table'],
    },
    _meta: { kind: 'read' },
  },
  { name: 'whoami', description: 'Who the seat reads as.', inputSchema: { type: 'object', properties: { detail: { type: 'boolean' } } }, _meta: { kind: 'read' } },
  { name: 'plan_job', description: 'Plan a new job. Nothing is written.', inputSchema: { type: 'object', properties: { job: { type: 'object' } }, required: ['job'] }, _meta: { kind: 'plan' } },
  { name: 'apply_job', description: 'Apply a planned job.', inputSchema: { type: 'object', properties: { job: { type: 'object' }, plan_hash: { type: 'string' } } }, _meta: { kind: 'write' } },
]

const READ_ROWS = TOOLS[1] as Tool
const WHOAMI = TOOLS[2] as Tool

const KEY = 'zz-test-key-not-a-real-one'

type Call = { url: string; headers: Record<string, string>; body: { method: string; params: { name?: string; arguments?: Record<string, unknown> } } }

/** A made-up seat: it lists `tools` and answers each call from `answer`. */
function fakeSeat(opts: { tools?: Tool[]; answer?: (name: string, args: Record<string, unknown>) => { text: string; isError?: boolean }; person?: boolean; typed?: string } = {}) {
  const calls: Call[] = []
  const out: string[] = []
  const err: string[] = []
  const written: Record<string, string> = {}
  const asked: string[] = []
  const io = {
    env: { PT_DEV_MCP_TOKEN: KEY } as Record<string, string | undefined>,
    fetch: async (url: string, init: { headers: Record<string, string>; body: string; signal?: AbortSignal }): Promise<{ ok: boolean; status: number; text: () => Promise<string> }> => {
      const body = JSON.parse(init.body) as Call['body']
      calls.push({ url, headers: init.headers, body })
      const result =
        body.method === 'tools/list'
          ? { tools: opts.tools ?? TOOLS }
          : (() => {
              const said: { text: string; isError?: boolean } = (opts.answer ?? (() => ({ text: '{}' })))(String(body.params.name), body.params.arguments ?? {})
              return { content: [{ type: 'text', text: said.text }], ...(said.isError ? { isError: true } : {}) }
            })()
      return { ok: true, status: 200, text: async () => JSON.stringify({ jsonrpc: '2.0', id: 1, result }) }
    },
    readFile: (path: string): string => {
      if (path in written) return written[path] as string
      throw new Error(`no file ${path}`)
    },
    writeFile: (path: string, text: string) => {
      written[path] = text
    },
    now: () => new Date('2026-12-02T21:00:00.000Z'),
    person: opts.person ?? true,
    ask: async (question: string): Promise<string> => {
      asked.push(question)
      return opts.typed ?? '3f9a'
    },
    out: (line: string) => out.push(line),
    err: (line: string) => err.push(line),
  }
  return { io, calls, out, err, written, asked, sent: () => calls.filter((c) => c.body.method === 'tools/call') }
}

describe('the command line as a command', () => {
  it('reads the three commands, their words and their flags', () => {
    expect(seat.parseCommand([])).toEqual({ ok: true, command: 'usage' })
    expect(seat.parseCommand(['verbs', 'job'])).toMatchObject({ ok: true, command: 'verbs', word: 'job' })
    expect(seat.parseCommand(['help', 'find_job'])).toMatchObject({ ok: true, command: 'help', verb: 'find_job' })
    expect(seat.parseCommand(['read', 'find_job', 'text=ZZ Test = one', '--out', 'jobs.json', '--timeout', '5'])).toMatchObject({
      ok: true,
      command: 'read',
      verb: 'find_job',
      pairs: [['text', 'ZZ Test = one']],
      flags: { out: 'jobs.json', timeoutSec: 5, count: false },
    })
    expect(seat.parseCommand(['read', 'read_rows', 'table=jobs_ledger', '--count', '--by', 'job_number'])).toMatchObject({
      ok: true,
      flags: { count: true, by: 'job_number' },
    })
  })

  it('refuses a key on the command line, however it is spelled', () => {
    for (const line of [
      ['verbs', '--key', 'abc'],
      ['read', 'find_job', 'text=a', '--token=abc'],
      ['read', 'find_job', 'text=a', '--X-Dev-Token', 'abc'],
      ['read', 'find_job', 'token=abc'],
      ['read', 'find_job', 'PT_DEV_MCP_TOKEN=abc'],
    ]) {
      expect(seat.parseCommand(line)).toEqual({ ok: false, error: seat.KEY_ON_LINE_WORDS })
    }
  })

  it('reads a plan line, which has no count', () => {
    expect(seat.parseCommand(['plan', 'plan_job', '--json', 'new-job.json', '--out', 'p.json'])).toMatchObject({
      ok: true,
      command: 'plan',
      verb: 'plan_job',
      pairs: [],
      flags: { json: 'new-job.json', out: 'p.json' },
    })
    expect(seat.parseCommand(['plan', 'plan_job', '--count'])).toMatchObject({ ok: false, error: 'A plan has no count. --count and --by go with read.' })
  })

  it('reads a write line: one plan file and nothing else', () => {
    expect(seat.parseCommand(['write', '.cache/seat-plans/plan_job-3f9a.json'])).toMatchObject({ ok: true, command: 'write', file: '.cache/seat-plans/plan_job-3f9a.json' })
    expect(seat.parseCommand(['write', 'p.json', '--timeout', '5'])).toMatchObject({ ok: true, flags: { timeoutSec: 5 } })
    for (const line of [['write'], ['write', 'a.json', 'b.json'], ['write', 'p.json', 'job={}'], ['write', 'p.json', 'plan_hash=abc'], ['write', 'p.json', '--json', 'x.json'], ['write', 'p.json', '--out', 'x.json'], ['write', 'p.json', '--count']]) {
      expect(seat.parseCommand(line)).toEqual({ ok: false, error: seat.WRITE_TAKES_A_FILE_WORDS })
    }
  })

  it('refuses a line it does not know, in words', () => {
    expect(seat.parseCommand(['apply', 'x'])).toMatchObject({ ok: false })
    expect(seat.parseCommand(['read', 'find_job', '--loud'])).toMatchObject({ ok: false, error: '--loud is not a flag this command knows.' })
    expect(seat.parseCommand(['read'])).toMatchObject({ ok: false })
    expect(seat.parseCommand(['read', 'find_job', '--out'])).toMatchObject({ ok: false, error: '--out needs a value.' })
    expect(seat.parseCommand(['read', 'find_job', '--by', 'id'])).toMatchObject({ ok: false, error: '--by goes with --count.' })
    expect(seat.parseCommand(['read', 'find_job', '--count', '--out', 'a.json'])).toMatchObject({ ok: false })
    expect(seat.parseCommand(['read', 'find_job', '--timeout', 'soon'])).toMatchObject({ ok: false })
  })
})

describe('where the key may go', () => {
  it('goes to an https address or to this machine, and nowhere else', () => {
    expect(seat.seatUrlRefusal(seat.SEAT_URL_DEFAULT)).toBeNull()
    expect(seat.seatUrlRefusal('http://127.0.0.1:8787/dev')).toBeNull()
    expect(seat.seatUrlRefusal('http://localhost:8787/dev')).toBeNull()
    expect(seat.seatUrlRefusal('http://example.com/dev')).toContain('https')
    expect(seat.seatUrlRefusal('not an address')).toContain('not an address')
  })
})

describe("the verb's kind is the seat's to say", () => {
  const tool = (kind?: string): Tool => ({ name: 'v', description: '', inputSchema: {}, ...(kind ? { _meta: { kind } } : {}) })

  it('runs a verb as a read only when the seat says it reads', () => {
    expect(seat.readRefusal(tool('read'), 'v')).toBeNull()
    expect(seat.readRefusal(tool('plan'), 'v')).toContain('is a plan verb, not a read. `seat plan v` runs it.')
    expect(seat.readRefusal(tool('write'), 'v')).toContain('is a write verb, not a read')
  })

  it('runs a verb as a plan only when the seat says it plans', () => {
    expect(seat.planRefusal(tool('plan'), 'v')).toBeNull()
    expect(seat.planRefusal(tool('read'), 'v')).toContain('is a read verb, not a plan. `seat read v` runs it.')
    expect(seat.planRefusal(tool('write'), 'v')).toContain('is a write verb, not a plan')
    expect(seat.planRefusal(tool(), 'v')).toContain('does not say what kind')
    expect(seat.planRefusal(undefined, 'nope')).toContain('no verb named "nope"')
  })

  it('refuses every verb of a seat that says no kind, and a kind it does not know', () => {
    expect(seat.readRefusal(tool(), 'v')).toContain('does not say what kind')
    expect(seat.readRefusal(tool('reads'), 'v')).toContain('does not say what kind')
    expect(seat.readRefusal(undefined, 'nope')).toContain('no verb named "nope"')
  })
})

describe('verbs and help', () => {
  it('lists each verb with its kind and one line, and counts what it shows', () => {
    expect(seat.verbsListing(TOOLS, 'job')).toEqual([
      'find_job   read   Find jobs by number, name or address',
      'plan_job   plan   Plan a new job',
      'apply_job  write  Apply a planned job',
      "3 of 5 verbs. `seat help <verb>` prints one verb's arguments.",
    ])
    expect(seat.verbsListing(TOOLS, null).at(-1)).toBe("5 verbs. `seat help <verb>` prints one verb's arguments.")
  })

  it('marks a verb whose kind the seat does not say', () => {
    const lines = seat.verbsListing([{ name: 'old_verb', description: 'An old one.', inputSchema: {} }], null)
    expect(lines[0]).toBe('old_verb  ?      An old one')
    expect(lines[1]).toContain('A ? is a verb whose kind the seat does not say.')
  })

  it('keeps a long first sentence to one line', () => {
    expect(seat.firstSentence('Short. And more.')).toBe('Short')
    const long = seat.firstSentence(`${'word '.repeat(60)}end.`)
    expect(long.length).toBeLessThanOrEqual(96)
    expect(long.endsWith('…')).toBe(true)
    expect(seat.firstSentence('Two\n  lines of words')).toBe('Two lines of words')
  })

  it("prints one verb's kind, words and arguments", () => {
    expect(seat.helpText(READ_ROWS)).toEqual([
      'read_rows · read',
      '',
      'Read rows of a table or view as yourself.',
      '',
      'Arguments:',
      '  table    string, required  Exact table or view name',
      '  select   string',
      '  filters  array',
      '  order    array',
      '  limit    number  1 to 200',
    ])
    expect(seat.helpText({ name: 'ping', description: 'Says so.', inputSchema: { type: 'object' } }).at(-1)).toBe('It takes no arguments.')
  })
})

describe("the verb's arguments", () => {
  const schema = READ_ROWS.inputSchema

  it("makes each value the type the seat's own schema names", () => {
    expect(seat.buildArgs([['table', '1042'], ['limit', '5'], ['filters', '[{"column":"id","op":"eq","value":1}]']], null, schema)).toEqual({
      ok: true,
      args: { table: '1042', limit: 5, filters: [{ column: 'id', op: 'eq', value: 1 }] },
    })
    expect(seat.buildArgs([['detail', 'true']], null, WHOAMI.inputSchema)).toEqual({ ok: true, args: { detail: true } })
  })

  it('takes the JSON file first and a word beside it second', () => {
    expect(seat.buildArgs([['limit', '3']], { table: 'jobs_ledger', limit: 50 }, schema)).toEqual({ ok: true, args: { table: 'jobs_ledger', limit: 3 } })
    expect(seat.buildArgs([], ['table'], schema)).toMatchObject({ ok: false })
  })

  it('refuses a value of the wrong kind, a name the verb does not take and a missing one', () => {
    expect(seat.buildArgs([['table', 't'], ['limit', 'many']], null, schema)).toMatchObject({ ok: false, error: 'limit takes a number, and "many" is not one.' })
    expect(seat.buildArgs([['table', 't'], ['filters', '{"a":1}']], null, schema)).toMatchObject({ ok: false, error: 'filters takes a JSON list.' })
    expect(seat.buildArgs([['table', 't'], ['filters', 'nope']], null, schema)).toMatchObject({ ok: false })
    expect(seat.buildArgs([['detail', 'yes']], null, WHOAMI.inputSchema)).toMatchObject({ ok: false, error: 'detail takes true or false.' })
    expect(seat.buildArgs([['table', 't'], ['tabel', 'x']], null, schema)).toMatchObject({
      ok: false,
      error: 'This verb takes no argument named "tabel". It takes table, select, filters, order, limit.',
    })
    expect(seat.buildArgs([['select', 'id']], null, schema)).toMatchObject({ ok: false, error: 'This verb needs table.' })
  })
})

describe('the one line a reply to a file prints', () => {
  it('says the rows, the bytes and the path', () => {
    expect(seat.replySummary('{"rows":3,"data":[1,2,3]}', 'jobs.json')).toBe('3 rows · 25 bytes · jobs.json')
    expect(seat.replySummary('[{"a":1}]', 'one.json')).toBe('1 row · 9 bytes · one.json')
    expect(seat.replySummary('{"matches":[1,2],"note":"x"}', 'm.json')).toBe('2 rows · 28 bytes · m.json')
  })

  it('counts nothing that is not plainly a list', () => {
    expect(seat.countOf('{"who":"ZZ Test","roles":["dev"],"tables":["a","b"]}')).toBeNull()
    expect(seat.countOf('{"who":"ZZ Test"}')).toBeNull()
    expect(seat.countOf('not json')).toBeNull()
    expect(seat.replySummary('{"who":"ZZ Test"}', 'w.json')).toBe('1 reply · 17 bytes · w.json')
  })

  it('says when the seat cut the reply', () => {
    const cut = `{"rows":2,"da\n… cut at 80000 of 123456 characters — narrow the select, add filters, or lower the limit.`
    expect(seat.replySummary(cut, 'big.json')).toContain('1 reply · ')
    expect(seat.replySummary(cut, 'big.json')).toContain('· big.json · cut by the seat at 80,000 of 123,456 characters')
  })
})

describe('a plan, its hash and its file', () => {
  const HASH = '3f9a0c5d7e1b2a4466887799aabbccddeeff00112233445566778899aabbc21b'

  it('reads the hash off the top of a plan, and nothing that is not one', () => {
    expect(seat.planHashOf({ plan_hash: HASH, words: 'A new job' })).toBe(HASH)
    expect(seat.planHashOf({ plan_hash: 'soon' })).toBeNull()
    expect(seat.planHashOf({ words: 'A new job' })).toBeNull()
    expect(seat.planHashOf([{ plan_hash: HASH }])).toBeNull()
    expect(seat.planHashOf(null)).toBeNull()
  })

  it('names the file by the verb and the first letters of the hash', () => {
    expect(seat.planFilePath('plan_job', HASH)).toBe('.cache/seat-plans/plan_job-3f9a0c5d.json')
    expect(seat.planFilePath('../x', HASH)).toBe('.cache/seat-plans/___x-3f9a0c5d.json')
    expect(seat.shortHash(HASH)).toBe('3f9a…c21b')
  })

  it('keeps what was asked, when, the hash and the whole plan', () => {
    const text = seat.planFileText('plan_job', { job: { name: 'ZZ Test, 7 Juniper Lane' } }, HASH, { plan_hash: HASH, words: 'A new job' }, '2026-12-02T21:00:00.000Z')
    expect(JSON.parse(text)).toEqual({
      verb: 'plan_job',
      arguments: { job: { name: 'ZZ Test, 7 Juniper Lane' } },
      plan_hash: HASH,
      planned_at: '2026-12-02T21:00:00.000Z',
      plan: { plan_hash: HASH, words: 'A new job' },
    })
    expect(text.endsWith('\n')).toBe(true)
  })

  it('prints a plan in outline: words cut, a list and a group as their size', () => {
    expect(
      seat.planOutline({ plan_hash: HASH, words: `A new job, ${'long '.repeat(40)}`, would: [{ a: 1 }, { a: 2 }], job: { name: 'ZZ Test' }, dry_run: true, note: null, rows: 3, one: ['x'] }),
    ).toEqual([
      `  words: ${`A new job, ${'long '.repeat(40)}`.slice(0, 99).trimEnd()}…`,
      '  would: 2 items',
      '  job: 1 part',
      '  dry_run: true',
      '  note: null',
      '  rows: 3',
      '  one: 1 item',
    ])
  })
})

describe('a write, read from a plan file', () => {
  const HASH = '3f9a0c5d7e1b2a4466887799aabbccddeeff00112233445566778899aabbc21b'
  const file = (over: Record<string, unknown> = {}) => ({ verb: 'plan_job', arguments: { job: { name: 'ZZ Test' } }, plan_hash: HASH, planned_at: '2026-12-02T21:00:00.000Z', plan: { plan_hash: HASH }, ...over })

  it("sends the plan's own arguments with its hash to the plan's apply", () => {
    expect(seat.writeFromPlanFile(file(), TOOLS)).toEqual({ ok: true, verb: 'apply_job', args: { job: { name: 'ZZ Test' }, plan_hash: HASH }, hash: HASH })
  })

  it('refuses a file that is not a plan file', () => {
    expect(seat.writeFromPlanFile(null, TOOLS)).toMatchObject({ ok: false })
    expect(seat.writeFromPlanFile([file()], TOOLS)).toMatchObject({ ok: false })
    expect(seat.writeFromPlanFile(file({ verb: 7 }), TOOLS)).toMatchObject({ ok: false })
    expect(seat.writeFromPlanFile(file({ arguments: 'job' }), TOOLS)).toMatchObject({ ok: false })
    expect(seat.writeFromPlanFile(file({ plan_hash: 'soon' }), TOOLS)).toMatchObject({ ok: false, error: expect.stringContaining('no plan hash') })
    expect(seat.writeFromPlanFile(file({ arguments: { job: {}, plan_hash: HASH } }), TOOLS)).toMatchObject({ ok: false })
  })

  it('refuses a hash that is not the hash of the plan the file holds', () => {
    expect(seat.writeFromPlanFile(file({ plan: { plan_hash: HASH.replace('3f9a', '0000') } }), TOOLS)).toMatchObject({ ok: false, error: "The file's hash is not the hash of the plan it holds." })
    expect(seat.writeFromPlanFile(file({ plan: undefined }), TOOLS)).toMatchObject({ ok: false, error: "The file's hash is not the hash of the plan it holds." })
  })

  it('refuses a plan that was already written', () => {
    expect(seat.writeFromPlanFile(file({ written_at: '2026-12-02T21:05:00.000Z' }), TOOLS)).toEqual({ ok: false, error: 'This plan was written at 2026-12-02T21:05:00.000Z. Plan again to write again.' })
  })

  it('applies only a plan verb the seat lists, through a write verb the seat lists', () => {
    expect(seat.writeFromPlanFile(file({ verb: 'find_job' }), TOOLS)).toMatchObject({ ok: false, error: expect.stringContaining('is not a plan verb') })
    expect(seat.writeFromPlanFile(file({ verb: 'apply_job' }), TOOLS)).toMatchObject({ ok: false, error: expect.stringContaining('is not a plan verb') })
    expect(seat.writeFromPlanFile(file({ verb: 'plan_nothing' }), TOOLS)).toMatchObject({ ok: false })
    const noApply = TOOLS.filter((t) => t.name !== 'apply_job')
    expect(seat.writeFromPlanFile(file(), noApply)).toMatchObject({ ok: false, error: 'The seat lists no write verb "apply_job" for this plan.' })
    const applyReads = TOOLS.map((t) => (t.name === 'apply_job' ? { ...t, _meta: { kind: 'read' } } : t))
    expect(seat.writeFromPlanFile(file(), applyReads)).toMatchObject({ ok: false })
    const oldSeat = TOOLS.map(({ _meta: _kind, ...tool }) => tool)
    expect(seat.writeFromPlanFile(file(), oldSeat)).toMatchObject({ ok: false })
  })

  it('refuses a plan whose apply takes other arguments', () => {
    expect(seat.writeFromPlanFile(file({ arguments: { job: {}, keep_note: 'x' } }), TOOLS)).toMatchObject({ ok: false, error: expect.stringContaining('takes no argument named "keep_note"') })
  })
})

describe('a count, a page at a time', () => {
  it('asks for the key column alone, in order, after the last value read', () => {
    const args = { table: 'clock_sessions', filters: [{ column: 'work_date', op: 'eq', value: '2026-12-01' }], select: '*', limit: 5 }
    expect(seat.countPageArgs(args, 'id', null)).toEqual({
      table: 'clock_sessions',
      filters: [{ column: 'work_date', op: 'eq', value: '2026-12-01' }],
      select: 'id',
      order: [{ column: 'id', ascending: true }],
      limit: 200,
    })
    expect(seat.countPageArgs(args, 'id', 'k200').filters).toEqual([
      { column: 'work_date', op: 'eq', value: '2026-12-01' },
      { column: 'id', op: 'gt', value: 'k200' },
    ])
    expect(args.filters).toHaveLength(1)
  })

  it('reads a page: its rows, where the next starts, and whether it was the last', () => {
    const page = (n: number, from = 0) => JSON.stringify({ rows: n, data: Array.from({ length: n }, (_, i) => ({ id: `k${String(from + i).padStart(4, '0')}` })) })
    expect(seat.countPageStep(page(200), 'id')).toEqual({ ok: true, rows: 200, last: 'k0199', done: false })
    expect(seat.countPageStep(page(5, 200), 'id')).toEqual({ ok: true, rows: 5, last: 'k0204', done: true })
    expect(seat.countPageStep(page(0), 'id')).toEqual({ ok: true, rows: 0, last: null, done: true })
  })

  it('stops, in words, on a column that repeats or is empty, and on a reply that is not a list', () => {
    expect(seat.countPageStep('{"rows":2,"data":[{"day":"a"},{"day":"a"}]}', 'day')).toMatchObject({ ok: false, error: expect.stringContaining('day repeats') })
    expect(seat.countPageStep('{"rows":2,"data":[{"id":"a"},{"id":null}]}', 'id')).toMatchObject({ ok: false, error: expect.stringContaining('have no id') })
    expect(seat.countPageStep('{"rows":0}', 'id')).toMatchObject({ ok: false })
    expect(seat.countPageStep('… cut', 'id')).toMatchObject({ ok: false })
  })
})

describe('the whole command, against a made-up seat', () => {
  it('sends nothing without a key, and nothing when the key is on the line', async () => {
    const none = fakeSeat()
    none.io.env = {}
    expect(await seat.runSeat(['verbs'], none.io)).toBe(2)
    expect(none.calls).toHaveLength(0)
    expect(none.err[0]).toContain('PT_DEV_MCP_TOKEN is not set')

    const onLine = fakeSeat()
    expect(await seat.runSeat(['read', 'find_job', 'text=a', '--key', 'abc'], onLine.io)).toBe(2)
    expect(onLine.calls).toHaveLength(0)
  })

  it('does not send the key over plain http to another machine', async () => {
    const s = fakeSeat()
    s.io.env = { PT_DEV_MCP_TOKEN: KEY, PT_DEV_MCP_URL: 'http://example.com/dev' }
    expect(await seat.runSeat(['verbs'], s.io)).toBe(2)
    expect(s.calls).toHaveLength(0)
  })

  it('lists the verbs and prints help from the seat itself', async () => {
    const s = fakeSeat()
    expect(await seat.runSeat(['verbs', 'job'], s.io)).toBe(0)
    expect(s.out).toHaveLength(4)
    expect(await seat.runSeat(['help', 'find_job'], s.io)).toBe(0)
    expect(s.out).toContain('find_job · read')
    expect(await seat.runSeat(['help', 'nope'], s.io)).toBe(2)
    expect(s.sent()).toHaveLength(0)
  })

  it('runs a read, with the key in its header and nowhere else', async () => {
    const s = fakeSeat({ answer: () => ({ text: '{"rows":1,"data":[{"id":"j1"}]}' }) })
    expect(await seat.runSeat(['read', 'find_job', 'text=ZZ Test'], s.io)).toBe(0)
    expect(s.out).toEqual(['{"rows":1,"data":[{"id":"j1"}]}'])
    expect(s.sent()).toHaveLength(1)
    expect(s.sent()[0]?.body.params).toEqual({ name: 'find_job', arguments: { text: 'ZZ Test' } })
    for (const call of s.calls) {
      expect(call.url).toBe(seat.SEAT_URL_DEFAULT)
      expect(call.headers['X-Dev-Token']).toBe(KEY)
      expect(JSON.stringify(call.body)).not.toContain(KEY)
    }
    expect([...s.out, ...s.err].join('\n')).not.toContain(KEY)
  })

  it('refuses a plan verb and a write verb before anything is sent to them', async () => {
    const s = fakeSeat()
    expect(await seat.runSeat(['read', 'plan_job', 'job={}'], s.io)).toBe(2)
    expect(await seat.runSeat(['read', 'apply_job', 'job={}', 'plan_hash=abc'], s.io)).toBe(2)
    expect(s.sent()).toHaveLength(0)
    expect(s.err[0]).toContain('"plan_job" is a plan verb, not a read')
    expect(s.err[1]).toContain('"apply_job" is a write verb, not a read')
  })

  it('runs a plan, writes its file and prints it in outline', async () => {
    const hash = '3f9a0c5d7e1b2a4466887799aabbccddeeff00112233445566778899aabbc21b'
    const s = fakeSeat({ answer: () => ({ text: JSON.stringify({ plan_hash: hash, words: 'A new job, "ZZ Test, 7 Juniper Lane"', would: [{ table: 'jobs_ledger' }] }) }) })
    expect(await seat.runSeat(['plan', 'plan_job', 'job={"name":"ZZ Test, 7 Juniper Lane"}'], s.io)).toBe(0)
    expect(s.sent()).toHaveLength(1)
    expect(s.sent()[0]?.body.params).toEqual({ name: 'plan_job', arguments: { job: { name: 'ZZ Test, 7 Juniper Lane' } } })
    expect(s.out).toEqual([
      'PLAN · nothing is written',
      '  words: A new job, "ZZ Test, 7 Juniper Lane"',
      '  would: 1 item',
      '  hash 3f9a…c21b · .cache/seat-plans/plan_job-3f9a0c5d.json',
    ])
    expect(JSON.parse(s.written['.cache/seat-plans/plan_job-3f9a0c5d.json'] ?? '')).toMatchObject({
      verb: 'plan_job',
      arguments: { job: { name: 'ZZ Test, 7 Juniper Lane' } },
      plan_hash: hash,
      planned_at: '2026-12-02T21:00:00.000Z',
    })

    expect(await seat.runSeat(['plan', 'plan_job', 'job={}', '--out', 'mine.json'], s.io)).toBe(0)
    expect(s.written['mine.json']).toBeDefined()
  })

  it('plans only a plan verb: a read and a write are refused before they are called', async () => {
    const s = fakeSeat()
    expect(await seat.runSeat(['plan', 'find_job', 'text=a'], s.io)).toBe(2)
    expect(await seat.runSeat(['plan', 'apply_job', 'job={}'], s.io)).toBe(2)
    expect(s.sent()).toHaveLength(0)
    expect(s.err[0]).toContain('"find_job" is a read verb, not a plan')
    expect(s.err[1]).toContain('"apply_job" is a write verb, not a plan')
    expect(s.written).toEqual({})
  })

  it('writes what was planned: the plan file in, the apply out, and nothing from the line', async () => {
    const hash = '3f9a0c5d7e1b2a4466887799aabbccddeeff00112233445566778899aabbc21b'
    const s = fakeSeat({
      answer: (name) => (name === 'plan_job' ? { text: JSON.stringify({ plan_hash: hash, words: 'A new job' }) } : { text: JSON.stringify({ applied: true, job: { id: 'j1', name: 'ZZ Test, 7 Juniper Lane' } }) }),
    })
    expect(await seat.runSeat(['plan', 'plan_job', 'job={"name":"ZZ Test, 7 Juniper Lane"}'], s.io)).toBe(0)
    const path = '.cache/seat-plans/plan_job-3f9a0c5d.json'
    s.out.length = 0
    expect(await seat.runSeat(['write', path], s.io)).toBe(0)
    expect(s.sent()).toHaveLength(2)
    expect(s.sent()[1]?.body.params).toEqual({ name: 'apply_job', arguments: { job: { name: 'ZZ Test, 7 Juniper Lane' }, plan_hash: hash } })
    expect(s.asked).toEqual([seat.WRITE_QUESTION])
    expect(s.out).toEqual([`WRITE · apply_job · plan 3f9a…c21b · ${path}`, '  words: A new job', 'WRITTEN · apply_job · plan 3f9a…c21b', '  applied: true', '  job: 2 parts'])
    // The file is marked as spent, so the same line a second time sends nothing.
    expect(JSON.parse(s.written[path] ?? '{}')).toMatchObject({ verb: 'plan_job', plan_hash: hash, written_at: expect.any(String) })
    expect(await seat.runSeat(['write', path], s.io)).toBe(2)
    expect(s.sent()).toHaveLength(2)
    expect(s.err[s.err.length - 1]).toContain('Plan again to write again.')
  })

  it('is a person\'s: a line with no terminal is refused before anything is sent', async () => {
    const hash = 'c'.repeat(64)
    const s = fakeSeat({ person: false, typed: 'cccc' })
    s.written['p.json'] = JSON.stringify({ verb: 'plan_job', arguments: { job: {} }, plan_hash: hash, plan: { plan_hash: hash } })
    expect(await seat.runSeat(['write', 'p.json'], s.io)).toBe(2)
    expect(s.calls).toHaveLength(0)
    expect(s.asked).toEqual([])
    expect(s.err).toEqual([seat.WRITE_NEEDS_A_PERSON_WORDS])
    // A read needs no person.
    expect(await seat.runSeat(['read', 'find_job', 'text=a'], s.io)).toBe(0)
  })

  it('writes only when the person types the first four of the hash', async () => {
    const hash = 'd00d' + 'e'.repeat(60)
    const file = JSON.stringify({ verb: 'plan_job', arguments: { job: {} }, plan_hash: hash, plan: { plan_hash: hash, words: 'A new job' } })
    for (const typed of ['', 'yes', 'y', 'd00', 'd00de', 'eeee']) {
      const s = fakeSeat({ typed })
      s.written['p.json'] = file
      expect(await seat.runSeat(['write', 'p.json'], s.io)).toBe(2)
      expect(s.sent()).toHaveLength(0)
      expect(s.out).toEqual(['WRITE · apply_job · plan d00d…eeee · p.json', '  words: A new job'])
      expect(s.err[0]).toContain('Not written')
      expect(JSON.parse(s.written['p.json'] ?? '{}')).not.toHaveProperty('written_at')
    }
    const s = fakeSeat({ typed: ' D00D ' })
    s.written['p.json'] = file
    expect(await seat.runSeat(['write', 'p.json'], s.io)).toBe(0)
    expect(s.sent()).toHaveLength(1)
    expect(seat.writeAnswerOk('d00d', hash)).toBe(true)
    expect(seat.writeAnswerOk(undefined, hash)).toBe(false)
    expect(seat.writeAnswerOk('', '')).toBe(false)
  })

  it('takes nothing but the file: an argument on a write line is refused before anything is sent', async () => {
    const s = fakeSeat()
    expect(await seat.runSeat(['write', 'p.json', 'job={"name":"another"}'], s.io)).toBe(2)
    expect(await seat.runSeat(['write', 'p.json', 'plan_hash=abc'], s.io)).toBe(2)
    expect(s.calls).toHaveLength(0)
  })

  it('calls no verb for a file it cannot read or that is not a plan', async () => {
    const s = fakeSeat()
    expect(await seat.runSeat(['write', 'missing.json'], s.io)).toBe(2)
    s.written['notes.json'] = '{"hello":"there"}'
    expect(await seat.runSeat(['write', 'notes.json'], s.io)).toBe(2)
    s.written['read.json'] = JSON.stringify({ verb: 'find_job', arguments: { text: 'a' }, plan_hash: 'a'.repeat(64) })
    expect(await seat.runSeat(['write', 'read.json'], s.io)).toBe(2)
    expect(s.sent()).toHaveLength(0)
    expect(s.err[1]).toContain('not a plan file')
    expect(s.err[2]).toContain('The verb was not called.')
  })

  it("says the seat's own refusal when the plan has moved, and reports no write", async () => {
    const hash = 'b'.repeat(64)
    const s = fakeSeat({ typed: 'bbbb', answer: () => ({ text: 'The plan no longer matches: plan again.', isError: true }) })
    s.written['p.json'] = JSON.stringify({ verb: 'plan_job', arguments: { job: {} }, plan_hash: hash, plan: { plan_hash: hash } })
    expect(await seat.runSeat(['write', 'p.json'], s.io)).toBe(1)
    expect(s.err).toEqual(['The plan no longer matches: plan again.'])
    expect(s.out).toEqual(['WRITE · apply_job · plan bbbb…bbbb · p.json'])
  })

  it('does not keep a plan on the server: keep is the connector\'s', async () => {
    const kept: Tool = { name: 'plan_hr_entry', description: 'Plan an HR entry.', inputSchema: { type: 'object', properties: { entry: { type: 'object' }, keep: { type: 'boolean' } } }, _meta: { kind: 'plan' } }
    const s = fakeSeat({ tools: [kept] })
    expect(await seat.runSeat(['plan', 'plan_hr_entry', 'entry={}', 'keep=true'], s.io)).toBe(2)
    expect(s.sent()).toHaveLength(0)
    expect(s.err[0]).toContain(seat.KEPT_PLAN_WORDS)
  })

  it('writes no file for a reply with no hash, and none for a refusal', async () => {
    const noHash = fakeSeat({ answer: () => ({ text: '{"words":"A plan with no hash"}' }) })
    expect(await seat.runSeat(['plan', 'plan_job', 'job={}'], noHash.io)).toBe(1)
    expect(noHash.written).toEqual({})
    expect(noHash.err[0]).toContain('no plan_hash')
    expect(noHash.err[1]).toBe('{"words":"A plan with no hash"}')
    expect(noHash.out).toEqual([])

    const refused = fakeSeat({ answer: () => ({ text: 'A job needs a customer.', isError: true }) })
    expect(await seat.runSeat(['plan', 'plan_job', 'job={}'], refused.io)).toBe(1)
    expect(refused.written).toEqual({})
    expect(refused.err).toEqual(['A job needs a customer.'])
  })

  it('reads nothing from a seat too old to say a verb\'s kind', async () => {
    const s = fakeSeat({ tools: TOOLS.map(({ _meta: _kind, ...tool }) => tool) })
    expect(await seat.runSeat(['read', 'find_job', 'text=a'], s.io)).toBe(2)
    expect(s.sent()).toHaveLength(0)
    expect(s.err[0]).toContain('server 0.140.0')
  })

  it('catches a slip in the arguments before the call', async () => {
    const s = fakeSeat()
    expect(await seat.runSeat(['read', 'find_job', 'txt=a'], s.io)).toBe(2)
    expect(s.sent()).toHaveLength(0)
    expect(s.err[0]).toContain('`seat help find_job` prints its arguments. The verb was not called.')
  })

  it('writes a reply to a file and prints one line', async () => {
    const reply = '{"rows":3,"data":[{"id":1},{"id":2},{"id":3}]}'
    const s = fakeSeat({ answer: () => ({ text: reply }) })
    expect(await seat.runSeat(['read', 'find_job', 'text=ZZ Test', '--out', 'jobs.json'], s.io)).toBe(0)
    expect(s.written['jobs.json']).toBe(reply)
    expect(s.out).toEqual([`3 rows · ${reply.length} bytes · jobs.json`])
  })

  it('takes the arguments from a JSON file', async () => {
    const s = fakeSeat({ answer: () => ({ text: '{"rows":0,"data":[]}' }) })
    s.written['args.json'] = '{"table":"jobs_ledger","filters":[{"column":"job_number","op":"eq","value":1042}]}'
    expect(await seat.runSeat(['read', 'read_rows', '--json', 'args.json', 'limit=1'], s.io)).toBe(0)
    expect(s.sent()[0]?.body.params.arguments).toEqual({ table: 'jobs_ledger', filters: [{ column: 'job_number', op: 'eq', value: 1042 }], limit: 1 })
    expect(await seat.runSeat(['read', 'read_rows', '--json', 'missing.json'], s.io)).toBe(2)
    expect(s.sent()).toHaveLength(1)
  })

  it('pages a table read to its end and prints the count alone', async () => {
    const ids = Array.from({ length: 405 }, (_, i) => `k${String(i).padStart(4, '0')}`)
    const s = fakeSeat({
      answer: (_name, args) => {
        const after = (args.filters as { column: string; op: string; value: string }[]).find((f) => f.op === 'gt')?.value
        const page = ids.filter((id) => after == null || id > after).slice(0, 200)
        return { text: JSON.stringify({ rows: page.length, data: page.map((id) => ({ id })) }) }
      },
    })
    expect(await seat.runSeat(['read', 'read_rows', 'table=clock_sessions', 'select=*', '--count'], s.io)).toBe(0)
    expect(s.out).toEqual(['405 rows'])
    expect(s.sent()).toHaveLength(3)
    expect(s.sent().map((c) => c.body.params.arguments?.select)).toEqual(['id', 'id', 'id'])
  })

  it('counts a reply that is a list, and refuses one that is not', async () => {
    const list = fakeSeat({ answer: () => ({ text: '[{"id":1},{"id":2}]' }) })
    expect(await seat.runSeat(['read', 'find_job', 'text=a', '--count'], list.io)).toBe(0)
    expect(list.out).toEqual(['2 rows'])
    const one = fakeSeat({ answer: () => ({ text: '{"who":"ZZ Test"}' }) })
    expect(await seat.runSeat(['read', 'whoami', '--count'], one.io)).toBe(1)
    expect(one.err[0]).toBe('This reply is not a list, so it has no count.')
  })

  it("says the seat's own refusal and writes no file", async () => {
    const s = fakeSeat({ answer: () => ({ text: 'No table or view named "nope" in the catalog.', isError: true }) })
    expect(await seat.runSeat(['read', 'read_rows', 'table=nope', '--out', 'x.json'], s.io)).toBe(1)
    expect(s.err).toEqual(['No table or view named "nope" in the catalog.'])
    expect(s.written).toEqual({})
    expect(s.out).toEqual([])
  })

  it('says so when the seat cannot be reached or answers with an error', async () => {
    const down = fakeSeat()
    down.io.fetch = async () => {
      throw Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } })
    }
    expect(await seat.runSeat(['verbs'], down.io)).toBe(1)
    expect(down.err[0]).toBe('The seat could not be reached: ENOTFOUND')

    const refused = fakeSeat()
    refused.io.fetch = async () => ({ ok: false, status: 401, text: async () => JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'Missing X-Dev-Token' } }) })
    expect(await seat.runSeat(['verbs'], refused.io)).toBe(1)
    expect(refused.err[0]).toBe('The seat refused the call: Missing X-Dev-Token')

    const slow = fakeSeat()
    slow.io.fetch = (_url: string, init: { signal?: AbortSignal }) =>
      new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))))
    expect(await seat.runSeat(['verbs', '--timeout', '0.02'], slow.io)).toBe(1)
    expect(slow.err[0]).toBe('The seat did not answer in 0.02 seconds. --timeout waits longer.')
  })
})

describe('the file itself', () => {
  it('imports nothing outside Node, so a worktree with no packages runs it', () => {
    const specifiers = [...String(source).matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)].map((m) => m[1])
    expect(specifiers.length).toBeGreaterThan(0)
    for (const specifier of specifiers) expect(specifier?.startsWith('node:')).toBe(true)
  })
})
