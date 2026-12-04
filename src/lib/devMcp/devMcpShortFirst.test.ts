import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getCaseBrief } from '../../../supabase/functions/_shared/devMcpCaseBrief'
import { getBid, type Row } from '../../../supabase/functions/_shared/devMcpComposites'
import { getPersonFile } from '../../../supabase/functions/_shared/devMcpPersonFile'
import { replyChars } from '../../../supabase/functions/_shared/devMcpReplyFit'
import {
  BID_LIST_ROWS,
  BID_LISTS,
  BID_PARTS,
  CASE_BRIEF_KEPT,
  CASE_BRIEF_MORE,
  CASE_BRIEF_PARTS,
  PERSON_FILE_SHORT_FIRST_WHY,
  bidMore,
  bidShortReply,
  caseBriefShortReply,
  personFileShortFirst,
  shortFirstAsk,
} from '../../../supabase/functions/_shared/devMcpShortFirst'
import { catalogReader } from './catalogReader'

const SERVER = readFileSync('supabase/functions/dev-mcp/index.ts', 'utf8')
const COMPOSITES = readFileSync('supabase/functions/_shared/devMcpComposites.ts', 'utf8')
const NOTES = readFileSync('docs/dev-mcp/SERVER_NOTES.md', 'utf8')
const README = readFileSync('docs/dev-mcp/README.md', 'utf8')

const BID = '99999999-2222-4333-8444-555555555555'
const PERSON = '11111111-2222-4333-8444-555555555555'
const DEV = { role: 'dev', todayYmd: '2026-12-04' }

/** A made-up bid of forty-four count rows, each priced, with a ledger of twelve notes: the shape of the heavy reply measured. */
function bidRows(): Record<string, Row[]> {
  const count = Array.from({ length: 44 }, (_, i) => ({ id: `c${i}`, bid_id: BID, count: i + 1, sequence_order: i, created_at: '2026-11-01T00:00:00Z', page: `P-${i}`, fixture: `ZZ Test fixture number ${i}`, group_tag: null, unit: null, bid_version_id: null, tags: [] }))
  return {
    bids: [{ id: BID, bid_number: '482', service_type_id: 'st1', project_name: 'ZZ Test Tower', address: '', notes: null, outcome: null, bid_value: null, itb_links: [], cover_letter_alt_texts: {}, holdout: false, include_payment_schedule: false }],
    service_types: [{ id: 'st1', ledger_job_prefix: 'J', ledger_bid_prefix: null }],
    bids_count_rows: count,
    bid_pricing_assignments: count.map((c, i) => ({ id: `a${i}`, bid_id: BID, count_row_id: c.id, price_book_entry_id: `e${i}`, created_at: '2026-11-01T00:00:00Z', is_fixed_price: false })),
    bids_submission_entries: Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, bid_id: BID, contact_method: 'phone', notes: `ZZ Test note ${i}, a line of words about a call.`, occurred_at: `2026-11-${String(28 - i).padStart(2, '0')}T15:00:00Z` })),
  }
}

describe('short first, the ask (punch list #484, mend 2)', () => {
  it('answers short unless detail is true, and takes parts in the reply\'s own order', () => {
    expect(shortFirstAsk('get_bid', {}, BID_PARTS)).toEqual({ ok: true, detail: false, parts: [] })
    expect(shortFirstAsk('get_bid', { detail: true }, BID_PARTS)).toEqual({ ok: true, detail: true, parts: [] })
    // A client that does not know the argument yet sends it as a word (0.140.0): the word asks too. A 1 or a yes does not.
    expect(shortFirstAsk('get_bid', { detail: 'true' }, BID_PARTS)).toMatchObject({ detail: true })
    expect(shortFirstAsk('get_bid', { detail: ' True ' }, BID_PARTS)).toMatchObject({ detail: true })
    for (const not of [1, 'yes', 'false', '', null, false]) expect(shortFirstAsk('get_bid', { detail: not }, BID_PARTS)).toMatchObject({ detail: false })
    expect(shortFirstAsk('get_bid', { parts: ['sends', ' count_rows ', 'sends'] }, BID_PARTS)).toEqual({ ok: true, detail: false, parts: ['count_rows', 'sends'] })
  })

  it('takes parts as a word too: a list written as JSON, or names set apart by commas', () => {
    expect(shortFirstAsk('get_bid', { parts: '["sends","count_rows"]' }, BID_PARTS)).toEqual({ ok: true, detail: false, parts: ['count_rows', 'sends'] })
    expect(shortFirstAsk('get_bid', { parts: 'sends, count_rows' }, BID_PARTS)).toEqual({ ok: true, detail: false, parts: ['count_rows', 'sends'] })
    expect(shortFirstAsk('get_bid', { parts: 'count_rows' }, BID_PARTS)).toEqual({ ok: true, detail: false, parts: ['count_rows'] })
    expect(shortFirstAsk('get_bid', { parts: '' }, BID_PARTS)).toEqual({ ok: true, detail: false, parts: [] })
    for (const bad of ['["sends", 3]', '[sends', 7, { sends: true }, ['sends', 3]]) expect(shortFirstAsk('get_bid', { parts: bad }, BID_PARTS).ok).toBe(false)
    const unknown = shortFirstAsk('get_bid', { parts: 'count_rows, takeoff_lines' }, BID_PARTS)
    expect(!unknown.ok && unknown.error).toContain('no block named takeoff_lines')
  })

  it('refuses a block it does not have, in words that name the ones it has', () => {
    const unknown = shortFirstAsk('get_bid', { parts: ['takeoff_lines'] }, BID_PARTS)
    expect(unknown).toEqual({ ok: false, error: `get_bid has no block named takeoff_lines. parts takes: ${BID_PARTS.join(', ')}.` })
    const notAList = shortFirstAsk('get_case_brief', { parts: 7 }, CASE_BRIEF_PARTS)
    expect(notAList.ok).toBe(false)
    expect(!notAList.ok && notAList.error).toContain('parts is a list of block names')
  })
})

describe('get_bid, short first', () => {
  it('keeps the bid\'s head and its money, and counts each list', async () => {
    const whole = (await getBid(catalogReader({ rows: bidRows() }), BID)) as Record<string, unknown>
    const short = bidShortReply(whole, [])
    // The row without the columns that hold nothing; a false stays, since false is a fact.
    expect(short.bid).toEqual({ label: 'B482', id: BID, bid_number: '482', service_type_id: 'st1', project_name: 'ZZ Test Tower', holdout: false, include_payment_schedule: false })
    expect(short.header).toBe(whole.header)
    expect(short.totals).toBe(whole.totals)
    expect(short.lists).toEqual({
      count_rows: { count: 44 },
      pricing_assignments: { count: 44 },
      versions: { count: 0 },
      sends: { count: 0 },
      submission_ledger: { count: 12, newest_at: '2026-11-28T15:00:00Z' },
      account_strip: { count: 0 },
    })
    expect(short.more).toBe(bidMore(6))
    expect(short.more).toContain('without its 6 empty columns')
    expect(short.more).toContain('get_bid { bid, detail: true }')
    for (const part of BID_PARTS) expect(short).not.toHaveProperty(part)
    // The weight is in the lists: the short reply is a small part of the whole one.
    expect(replyChars(short)).toBeLessThan(2000)
    expect(replyChars(whole)).toBeGreaterThan(replyChars(short) * 8)
  })

  it('adds a list whole when parts names it, under the name the whole reply gives it', async () => {
    const whole = (await getBid(catalogReader({ rows: bidRows() }), BID)) as Record<string, unknown>
    const short = bidShortReply(whole, ['count_rows', 'submission_ledger'])
    expect(short.count_rows).toBe(whole.count_rows)
    expect(short.submission_ledger).toBe(whole.submission_ledger)
    expect(short).not.toHaveProperty('pricing_assignments')
    expect((short.lists as Record<string, unknown>).count_rows).toEqual({ count: 44 })
  })

  it('says so when a list stands at its read\'s limit, and keeps the reason of one that could not be read', () => {
    const full = Array.from({ length: BID_LIST_ROWS.count_rows }, (_, i) => ({ id: `c${i}` }))
    const short = bidShortReply({ bid: { id: BID }, count_rows: full, pricing_assignments: { error: 'timeout' }, versions: [], sends: [], submission_ledger: [], account_strip: [] }, [])
    const lists = short.lists as Record<string, Record<string, unknown>>
    expect(lists.count_rows).toEqual({ count: 200, note: 'the read stops at 200 rows, so there may be more: read_rows on bids_count_rows, bid_id eq, reads on' })
    expect(lists.pricing_assignments).toEqual({ error: 'timeout' })
    expect(lists.submission_ledger).toEqual({ count: 0 })
  })

  it('the kernel reads each list to the limit the short reply names', () => {
    for (const l of BID_LISTS.filter((x) => x.limit != null)) {
      expect(COMPOSITES).toContain(`reader.rows('${l.from}', {`)
      expect(COMPOSITES).toContain(`limit: BID_LIST_ROWS.${l.part} }`)
    }
    expect(BID_PARTS).toEqual(['count_rows', 'pricing_assignments', 'versions', 'sends', 'submission_ledger', 'account_strip'])
  })
})

describe('get_case_brief, short first', () => {
  it('every block of the brief is kept, comes on asking, or is the whole brief\'s own guide', async () => {
    const whole = await getCaseBrief(catalogReader({ rows: { people: [{ id: PERSON, name: 'ZZ Test Person', kind: 'helper', start_date: '2026-02-01', end_date: null, archived_at: null, account_user_id: null }] } }), { person: PERSON }, DEV)
    if ('refused' in whole) throw new Error(whole.refused)
    // A block added to the brief later must be given a side here, or this fails.
    expect(Object.keys(whole).sort()).toEqual([...CASE_BRIEF_KEPT, ...CASE_BRIEF_PARTS, 'read_next'].sort())
    const short = caseBriefShortReply(whole, [])
    expect(Object.keys(short)).toEqual([...CASE_BRIEF_KEPT, 'more'])
    expect(short.manifest).toBe(whole.manifest)
    expect(short.reading).toBe(whole.reading)
    expect(short.more).toBe(CASE_BRIEF_MORE)
    expect(CASE_BRIEF_MORE).toContain('get_case_brief { person, detail: true }')
    for (const part of CASE_BRIEF_PARTS) expect(CASE_BRIEF_MORE).toContain(part)
    expect(replyChars(short)).toBeLessThan(replyChars(whole))
  })

  it('adds the blocks parts names, in the brief\'s order, and keeps only the shortened notes about blocks it holds', () => {
    const brief = {
      person: { id: PERSON },
      read_as: DEV,
      reading: { rules: [] },
      manifest: { parts: [] },
      shortened: {
        why: 'As asked this reply is 90,000 characters, and the door cuts a reply at 80,000.',
        blocks: [
          { block: 'documents.sections', kept: 'at most 40 headings a document', read_whole: 'get_person_document' },
          { block: 'matter.steps and matter.documents', kept: 'the latest 40', read_whole: 'read_rows' },
          { block: 'evidence', kept: 'the newest 100 of 300 records', read_whole: 'get_person_file' },
        ],
      },
      held: [],
      counts: { entries: 2 },
      agent_notes: null,
      summary: { text: 'A page.' },
      matter: { id: 'm1' },
      evidence: [{ id: 'r1' }],
      documents: [{ id: 'd1' }],
      read_next: 'whole brief only',
    }
    const short = caseBriefShortReply(brief, [])
    expect(short.shortened).toBeNull()
    expect(short).not.toHaveProperty('summary')
    expect(short).not.toHaveProperty('read_next')
    const asked = caseBriefShortReply(brief, ['summary', 'matter', 'documents'])
    expect(Object.keys(asked)).toEqual([...CASE_BRIEF_KEPT, 'summary', 'matter', 'documents', 'more'])
    expect(asked.summary).toBe(brief.summary)
    expect(asked.shortened).toEqual({ why: brief.shortened.why, blocks: [brief.shortened.blocks[0], brief.shortened.blocks[1]] })
  })
})

describe('get_person_file, short first', () => {
  it('brief is the reply unless the call asks for the whole file', () => {
    expect(personFileShortFirst({})).toEqual({ ok: true, brief: true, short_first: true })
    expect(personFileShortFirst({ lane: 'said' })).toEqual({ ok: true, brief: true, short_first: true })
    expect(personFileShortFirst({ detail: true })).toEqual({ ok: true, brief: false, short_first: false })
    expect(personFileShortFirst({ brief: false })).toEqual({ ok: true, brief: false, short_first: false })
    // A call that asks for brief itself is answered as it always was.
    expect(personFileShortFirst({ brief: true })).toEqual({ ok: true, brief: true, short_first: false })
    expect(personFileShortFirst({ line_chars: 60 })).toEqual({ ok: true, brief: undefined, short_first: false })
    // The words a client sends for a boolean it does not know (0.140.0).
    expect(personFileShortFirst({ detail: 'true' })).toEqual({ ok: true, brief: false, short_first: false })
    expect(personFileShortFirst({ brief: 'false' })).toEqual({ ok: true, brief: false, short_first: false })
    expect(personFileShortFirst({ brief: 'true' })).toEqual({ ok: true, brief: true, short_first: false })
    expect(personFileShortFirst({ detail: 'true', brief: 'true' }).ok).toBe(false)
  })

  it('refuses a call that asks for whole and short at once', () => {
    for (const args of [{ detail: true, brief: true }, { detail: true, line_chars: 60 }]) {
      const out = personFileShortFirst(args)
      expect(out.ok).toBe(false)
      expect(!out.ok && out.error).toContain('Ask for one.')
    }
  })

  it('the kernel says why the reply is short, and names the call that answers it whole', async () => {
    const reader = catalogReader({ rows: { people: [{ id: PERSON, name: 'ZZ Test Person', kind: 'helper', start_date: '2026-02-01', end_date: null, archived_at: null, account_user_id: null }] } })
    const byDefault = await getPersonFile(reader, { person: PERSON, brief: true, short_first: true }, DEV)
    if ('refused' in byDefault) throw new Error(byDefault.refused)
    expect(byDefault.shortened?.why).toBe(PERSON_FILE_SHORT_FIRST_WHY)
    expect(PERSON_FILE_SHORT_FIRST_WHY).toContain('get_person_file { person, detail: true }')
    const asked = await getPersonFile(reader, { person: PERSON, brief: true }, DEV)
    if ('refused' in asked) throw new Error(asked.refused)
    expect(asked.shortened?.why).toBe('You asked for brief.')
    const whole = await getPersonFile(reader, { person: PERSON, brief: false }, DEV)
    if ('refused' in whole) throw new Error(whole.refused)
    expect(whole.shortened).toBeNull()
  })
})

describe('short first, the seat\'s wiring', () => {
  it('the three verbs take detail, and the handlers answer through the kernel', () => {
    expect(SERVER).toContain("const SERVER_VERSION = '0.140.0'")
    expect(SERVER).toContain("const ask = shortFirstAsk('get_bid', args, BID_PARTS)")
    expect(SERVER).toContain("return composite('refused' in out || ask.detail ? out : bidShortReply(out, ask.parts), 'bids')")
    expect(SERVER).toContain("const ask = shortFirstAsk('get_case_brief', args, CASE_BRIEF_PARTS)")
    expect(SERVER).toContain('return ok(ask.detail ? out : caseBriefShortReply(out, ask.parts), { target: out.person.id, rowCount: out.entries.count })')
    expect(SERVER).toContain('const short = personFileShortFirst(args)')
    expect(SERVER).toContain('brief: short.brief, line_chars: args.line_chars, short_first: short.short_first }')
    // Each verb's schema names the argument that answers the whole reply.
    expect(SERVER.match(/detail: \{ type: 'boolean'/g)?.length).toBe(4)
    // The blocks a description names are the blocks the kernel takes.
    expect(SERVER).toContain(`lists to add whole to the short reply: ${BID_PARTS.join(', ')}`)
    expect(SERVER).toContain(`blocks to add to the short brief: ${CASE_BRIEF_PARTS.join(', ')}`)
  })

  it('the seat\'s own docs say so', () => {
    expect(NOTES).toContain('0.139.0')
    expect(NOTES).toContain('0.140.0')
    expect(README).toContain('detail: true')
    expect(README).toContain('0.139.0')
  })
})
