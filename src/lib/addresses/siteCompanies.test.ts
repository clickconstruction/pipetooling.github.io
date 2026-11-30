import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { siteOtherHolders, siteOtherPaperIds, SITE_ASK_CONFIRM_NAMED, SITE_ASK_WORDS, SITE_WHY, gatherSiteCompanies, runSiteAsk, siteAskButton, siteAskConfirm, siteAskOutcomeWords, siteAskRows, siteAskSummary, siteCompanySub, siteHeldDoor, sitePaperStates, supplyHouseSigner, whyAwarded, whyGc, whyWorkOrder, type SiteCompanySeen, type SitePaperState } from './siteCompanies'

// Every company here is made up.
const seen: SiteCompanySeen[] = [
  { kind: 'supply_house', id: 'sh-1', name: 'Hill Country Supply (sample)', why: SITE_WHY.jobAccount, signer: { name: 'Pat Rivera', email: 'pat@example.com' } },
  { kind: 'supply_house', id: 'sh-1', name: 'Hill Country Supply (sample)', why: SITE_WHY.priceRequest, signer: null },
  { kind: 'supply_house', id: 'sh-2', name: 'Lone Star Pipe (sample)', why: SITE_WHY.priceRequest, signer: null },
  { kind: 'sub', id: 'p-1', name: 'Sample Tile Crew', why: whyWorkOrder('2391'), signer: { name: 'Lee Tran', email: 'lee@example.com' } },
  { kind: 'gc', id: 'c-1', name: 'Sample Builders', why: whyGc('2391'), signer: { name: 'Morgan Diaz', email: 'morgan@example.com' } },
  { kind: 'gc', id: 'c-1', name: 'Sample Builders', why: whyGc('2392'), signer: null },
  { kind: 'trade', id: 't-1', name: 'Sample Electric Co.', why: whyAwarded('Electrical'), signer: { name: 'Dana Ortiz', email: 'dana@example.com' } },
]

describe('the outside companies on a site', () => {
  it('is one row a company, however many times the site names it, with every reason kept in order', () => {
    const all = gatherSiteCompanies(seen)
    expect(all.map((c) => c.key).sort()).toEqual(['gc:c-1', 'sub:p-1', 'supply_house:sh-1', 'supply_house:sh-2', 'trade:t-1'])
    const supply = all.find((c) => c.key === 'supply_house:sh-1')!
    expect(supply.whys).toEqual(['has a job account here', 'asked to price a bid here'])
    // The first person with an address is who signs.
    expect(supply.signer).toEqual({ name: 'Pat Rivera', email: 'pat@example.com' })
    expect(all.find((c) => c.key === 'gc:c-1')!.whys).toEqual(['GC on Job 2391', 'GC on Job 2392'])
  })

  it('leaves out a row with no id or no name, and a signer with no address', () => {
    const all = gatherSiteCompanies([
      { kind: 'supply_house', id: '', name: 'Nameless', why: SITE_WHY.jobAccount },
      { kind: 'supply_house', id: 'sh-9', name: '  ', why: SITE_WHY.jobAccount },
      { kind: 'trade', id: 't-9', name: 'Sample Roofing', why: whyAwarded('Roofing'), signer: { name: 'Sam', email: '  ' } },
    ])
    expect(all.map((c) => c.key)).toEqual(['trade:t-9'])
    expect(all[0]!.signer).toBeNull()
  })

  it('says what each company is and why it is on the site', () => {
    const all = gatherSiteCompanies(seen)
    const sub = (key: string) => siteCompanySub(all.find((c) => c.key === key)!)
    expect(sub('supply_house:sh-1')).toBe('Supply house · has a job account here · asked to price a bid here')
    expect(sub('sub:p-1')).toBe('Sub · a work order on Job 2391')
    expect(sub('trade:t-1')).toBe('Trade company · awarded Electrical')
    // A GC's reason already says what it is.
    expect(sub('gc:c-1')).toBe('GC on Job 2391 · GC on Job 2392')
    expect(whyWorkOrder('')).toBe('a work order here')
    expect(whyGc(null)).toBe('GC on a job here')
    expect(whyAwarded('')).toBe('awarded a trade here')
  })
})

describe('who the press asks', () => {
  const states = new Map<string, SitePaperState>([
    ['trade:t-1', { status: 'signed', day: '2026-11-20', opened: true }],
    ['gc:c-1', { status: 'out', day: '2026-11-26', opened: false }],
  ])
  const rows = siteAskRows(gatherSiteCompanies(seen), states)
  const row = (key: string) => rows.find((r) => r.key === key)!

  it('asks a company with someone to sign, and sends a paper that is out again', () => {
    expect(row('supply_house:sh-1')).toMatchObject({ state: 'ready', chip: null, held: null, who: 'Pat Rivera · pat@example.com' })
    expect(row('gc:c-1')).toMatchObject({ state: 'out', chip: 'sent Nov 26, never opened', held: null })
    expect(siteAskRows(gatherSiteCompanies(seen), new Map([['gc:c-1', { status: 'out', day: '2026-11-26', opened: true }]])).find((r) => r.key === 'gc:c-1')!.chip).toBe('sent Nov 26, opened, not signed')
  })

  it('never asks a company that has signed for the site', () => {
    expect(row('trade:t-1')).toMatchObject({ state: 'signed', chip: 'signed Nov 20', held: null })
  })

  it('holds a company with nobody to sign, and says why with its door', () => {
    expect(row('supply_house:sh-2')).toMatchObject({ state: 'held', who: SITE_ASK_WORDS.nobody, held: SITE_ASK_WORDS.heldNoEmail })
  })

  it('asks a sub as any company is asked: a sub’s own paper can name the site', () => {
    expect(row('sub:p-1')).toMatchObject({ state: 'ready', held: null, who: 'Lee Tran · lee@example.com' })
  })

  it('lists who can be asked first, then who signed, then who is held', () => {
    expect(rows.map((r) => r.state)).toEqual(['ready', 'ready', 'out', 'signed', 'held'])
  })

  it('the button says exactly how many it asks, and is dead with nobody', () => {
    expect(siteAskButton(3)).toEqual({ label: 'Ask 3 companies to sign', dead: false })
    expect(siteAskButton(1)).toEqual({ label: 'Ask 1 company to sign', dead: false })
    expect(siteAskButton(0)).toEqual({ label: 'Nobody to ask', dead: true })
  })

  it('the line under the list counts what the press leaves alone, and names a paper that goes again', () => {
    expect(siteAskSummary(rows, new Set(['supply_house:sh-1', 'gc:c-1']))).toBe('1 has signed. 1 is held. Sample Builders is sent its paper again.')
    expect(siteAskSummary(rows, new Set(['supply_house:sh-1']))).toBe('1 has signed. 1 is held.')
    expect(siteAskSummary(siteAskRows(gatherSiteCompanies(seen.slice(0, 1)), new Map()), new Set(['supply_house:sh-1']))).toBe('')
  })

  it('every sentence a person reads passes the plain-words rules', () => {
    const words = [SITE_ASK_WORDS.title, SITE_ASK_WORDS.pressLead, SITE_ASK_WORDS.lead, SITE_ASK_WORDS.nobody, SITE_ASK_WORDS.heldNoEmail, SITE_ASK_WORDS.none, siteAskSummary(rows, new Set(['gc:c-1']))]
    for (const w of words) expect(plainWordsFailures(w)).toEqual([])
  })
})

describe('who signs for a supply house', () => {
  const people = [
    { id: 'r1', name: 'Counter', email: '', role: 'price_requests' },
    { id: 'r2', name: 'Pat Rivera', email: 'pat@example.com', role: 'price_requests' },
    { id: 'r3', name: 'Jo Accounts', email: 'jo@example.com', role: 'job_accounts' },
    { id: 'r4', name: 'Sam Default', email: 'sam@example.com', role: 'billing', isDefault: true },
  ]
  it('is the rep the job account names, when that rep has an address', () => {
    expect(supplyHouseSigner(people, 'r2')).toEqual({ name: 'Pat Rivera', email: 'pat@example.com' })
    // A named rep with no address cannot be sent anything: the next choice signs.
    expect(supplyHouseSigner(people, 'r1')).toEqual({ name: 'Jo Accounts', email: 'jo@example.com' })
  })
  it('else the rep kept for job accounts, else the default person, else anyone with an address', () => {
    expect(supplyHouseSigner(people, null)).toEqual({ name: 'Jo Accounts', email: 'jo@example.com' })
    expect(supplyHouseSigner(people.filter((p) => p.id !== 'r3'), null)).toEqual({ name: 'Sam Default', email: 'sam@example.com' })
    expect(supplyHouseSigner(people.slice(0, 2), null)).toEqual({ name: 'Pat Rivera', email: 'pat@example.com' })
  })
  it('else whoever a price request went to, and nobody when there is no address at all', () => {
    expect(supplyHouseSigner([people[0]!], null, { name: 'Quote Desk', email: 'quotes@example.com' })).toEqual({ name: 'Quote Desk', email: 'quotes@example.com' })
    expect(supplyHouseSigner([people[0]!], null, { name: 'Quote Desk', email: ' ' })).toBeNull()
    expect(supplyHouseSigner([], null)).toBeNull()
  })
})

describe('what the site’s own papers say of each company', () => {
  const companies = gatherSiteCompanies(seen)
  const names = new Map<string, string[]>([
    ['supply_house:sh-1', ['party:c-sh1', 'party:c-sh1-rep']],
    ['gc:c-1', ['party:c-gc']],
    ['trade:t-1', ['party:c-trade']],
  ])
  const rows = [
    { person_name: 'party:c-sh1-rep', document_name: 'Vendor paper', status: 'sent', sent_at: '2026-11-26T15:00:00Z', signer_last_viewed_at: null, signed_at: null },
    { person_name: 'party:c-gc', document_name: 'Vendor paper', status: 'sent', sent_at: '2026-11-25T15:00:00Z', signer_last_viewed_at: '2026-11-25T16:00:00Z', signed_at: null },
    { person_name: 'party:c-trade', document_name: 'Vendor paper', status: 'signed', sent_at: '2026-11-19T15:00:00Z', signer_last_viewed_at: '2026-11-20T10:00:00Z', signed_at: '2026-11-20' },
    { person_name: 'party:c-trade', document_name: 'Another paper', status: 'sent', sent_at: '2026-11-27T15:00:00Z', signer_last_viewed_at: null, signed_at: null },
    { person_name: 'party:c-gc', document_name: 'Vendor paper', status: 'draft', sent_at: null, signer_last_viewed_at: null, signed_at: null },
  ]
  it('reads signed, out and opened by the paper’s own name, on any contact that is the company', () => {
    const states = sitePaperStates(companies, names, rows, 'Vendor paper')
    expect(states.get('supply_house:sh-1')).toEqual({ status: 'out', day: '2026-11-26', opened: false })
    expect(states.get('gc:c-1')).toEqual({ status: 'out', day: '2026-11-25', opened: true })
    expect(states.get('trade:t-1')).toEqual({ status: 'signed', day: '2026-11-20', opened: true })
  })
  it('a company with no paper, a draft never sent, or a paper by another name has no entry', () => {
    const states = sitePaperStates(companies, names, rows, 'Vendor paper')
    expect(states.has('supply_house:sh-2')).toBe(false)
    expect(sitePaperStates(companies, names, [rows[4]!], 'Vendor paper').size).toBe(0)
    expect(sitePaperStates(companies, names, rows, 'Another paper').get('trade:t-1')).toEqual({ status: 'out', day: '2026-11-27', opened: false })
  })
  it('a signature wins over a later copy that is out', () => {
    const both = [rows[2]!, { ...rows[0]!, person_name: 'party:c-trade' }]
    expect(sitePaperStates(companies, names, both, 'Vendor paper').get('trade:t-1')?.status).toBe('signed')
  })
})

describe('the confirm before any email goes (finding 530)', () => {
  const company = (i: number, state: 'ready' | 'out' | 'signed' | 'held' = 'ready') => ({
    key: `supply_house:sh-${i}`,
    kind: 'supply_house' as const,
    id: `sh-${i}`,
    name: `Sample Supply ${i}`,
    whys: [],
    signer: state === 'held' ? null : { name: `Signer ${i}`, email: `signer${i}@example.com` },
    state,
    sub: 'Supply house',
    who: '',
    chip: null,
    held: state === 'held' ? 'Held: no email on file.' : null,
  })

  it('names each company that is ticked and can be asked, with who signs and the address, and the press says the act and its count', () => {
    const rows = [company(1), company(2, 'out'), company(3, 'signed'), company(4, 'held'), company(5)]
    const ask = siteAskConfirm(rows as never, new Set(['supply_house:sh-1', 'supply_house:sh-2', 'supply_house:sh-3', 'supply_house:sh-4']), ' Vendor secrecy agreement (sample) ', ' Larkspur Row ')
    expect(ask).toEqual({
      title: 'Email 2 companies?',
      message: [
        '2 emails go out now, each with Vendor secrecy agreement (sample) and its own signing link, for Larkspur Row. An email cannot be taken back.',
        '',
        'Sample Supply 1: Signer 1, signer1@example.com',
        'Sample Supply 2: Signer 2, signer2@example.com. Its paper is sent again.',
      ].join('\n'),
      confirmLabel: 'Email 2 companies',
    })
  })

  it('says one email for one company, and is nothing with nobody to ask', () => {
    const one = siteAskConfirm([company(1)] as never, new Set(['supply_house:sh-1']), 'Vendor paper', '')
    expect(one?.title).toBe('Email 1 company?')
    expect(one?.confirmLabel).toBe('Email 1 company')
    expect(one?.message.split('\n')[0]).toBe('One email goes out now, each with Vendor paper and its own signing link. An email cannot be taken back.')
    expect(siteAskConfirm([company(1)] as never, new Set(), 'Vendor paper', 'Larkspur Row')).toBeNull()
    expect(siteAskConfirm([company(3, 'signed'), company(4, 'held')] as never, new Set(['supply_house:sh-3', 'supply_house:sh-4']), 'Vendor paper', 'Larkspur Row')).toBeNull()
  })

  it('names the first twenty and says how many more go, and counts them all on the press', () => {
    const rows = Array.from({ length: SITE_ASK_CONFIRM_NAMED + 3 }, (_, i) => company(i + 1))
    const ask = siteAskConfirm(rows as never, new Set(rows.map((r) => r.key)), 'Vendor paper', 'Larkspur Row')!
    const lines = ask.message.split('\n')
    expect(lines).toHaveLength(2 + SITE_ASK_CONFIRM_NAMED + 1)
    expect(lines[lines.length - 1]).toBe('And 3 more companies.')
    expect(ask.confirmLabel).toBe('Email 23 companies')
  })

  it('its own sentences pass the plain-words rules', () => {
    const ask = siteAskConfirm([company(1), company(2)] as never, new Set(['supply_house:sh-1', 'supply_house:sh-2']), 'Vendor paper', 'Larkspur Row')!
    for (const line of [ask.message.split('\n')[0]!, 'And 3 more companies.', ask.confirmLabel]) expect(plainWordsFailures(line), line).toEqual([])
  })
})

describe('the run', () => {
  const rows = siteAskRows(gatherSiteCompanies(seen), new Map())
  it('asks each ticked company in turn, keeps going past one that fails, and names it with its reason', async () => {
    const asked: string[] = []
    const out = await runSiteAsk(rows, new Set(['supply_house:sh-1', 'gc:c-1', 'trade:t-1']), async (r) => {
      asked.push(r.key)
      if (r.key === 'gc:c-1') throw new Error('The address bounced.')
    })
    expect(asked).toEqual(['supply_house:sh-1', 'gc:c-1', 'trade:t-1'])
    expect(out.done).toEqual(['supply_house:sh-1', 'trade:t-1'])
    expect(out.failed).toEqual([{ key: 'gc:c-1', name: 'Sample Builders', reason: 'The address bounced.' }])
  })
  it('never asks a held row or a signed one, ticked or not', async () => {
    const withSigned = siteAskRows(gatherSiteCompanies(seen), new Map([['trade:t-1', { status: 'signed' as const, day: '2026-11-20', opened: true }]]))
    const asked: string[] = []
    await runSiteAsk(withSigned, new Set(withSigned.map((r) => r.key)), async (r) => void asked.push(r.key))
    expect(asked).toEqual(['supply_house:sh-1', 'sub:p-1', 'gc:c-1'])
  })
})

describe('a held company’s door, and the words after a run', () => {
  it('links the GC’s record, and says where a supply house or a trade company takes its address', () => {
    expect(siteHeldDoor({ kind: 'gc', id: 'c-1' })).toEqual({ href: '/customers/c-1', words: 'Open its record' })
    expect(siteHeldDoor({ kind: 'supply_house', id: 'sh-2' })).toEqual({ href: null, words: 'Add a rep with an email on Materials, under Supply Houses.' })
    expect(siteHeldDoor({ kind: 'trade', id: 't-1' }).href).toBeNull()
  })
  it('says how many were asked and how many were not', () => {
    expect(siteAskOutcomeWords(3, 0)).toMatchObject({ line: 'Asked 3 companies.', head: null, tone: 'success' })
    expect(siteAskOutcomeWords(2, 1)).toMatchObject({ line: 'Asked 2 companies. 1 did not send.', tone: 'warning' })
    expect(siteAskOutcomeWords(0, 2).tone).toBe('error')
  })
})

describe('whoever else holds the site’s paper (finding 531)', () => {
  const PAPER = 'Vendor paper'
  const names = new Map<string, string[]>([
    ['supply_house:sh-1', ['party:c-own', 'party:c-rep']],
    ['gc:c-1', ['party:c-gc']],
  ])
  const row = (id: string, person: string, status: string, over: Record<string, unknown> = {}) => ({ id, person_name: person, document_name: PAPER, status, signed_at: null, sent_at: null, signer_last_viewed_at: null, ...over })

  it('is the site’s papers no listed company holds, that were sent or signed', () => {
    const rows = [
      row('d1', 'party:c-rep', 'signed'),
      row('d2', 'party:c-other', 'signed'),
      row('d3', 'party:c-third', 'sent'),
      // A draft never sent is nothing yet, and another paper is another paper.
      row('d4', 'party:c-draft', 'unsent'),
      { ...row('d5', 'party:c-fourth', 'signed'), document_name: 'Another paper' },
    ]
    expect(siteOtherPaperIds(names, rows, PAPER)).toEqual(['d2', 'd3'])
    expect(siteOtherPaperIds(new Map(), [], PAPER)).toEqual([])
  })

  it('never lists our own people, who sign the same paper for a site: a party’s paper and a roster sub’s own alone', () => {
    const rows = [row('d1', 'Pat Tallman', 'signed'), row('d2', 'Sample Tile Crew', 'signed'), row('d3', 'party:c-other', 'sent')]
    expect(siteOtherPaperIds(names, rows, PAPER)).toEqual(['d3'])
    expect(siteOtherPaperIds(names, rows, PAPER, new Set(['Sample Tile Crew']))).toEqual(['d2', 'd3'])
  })

  it('one row a holder: a signature wins over a copy that is out, and the newest copy out stands for the rest', () => {
    const holders = siteOtherHolders([
      { ...row('d1', 'party:c-a', 'sent', { sent_at: '2026-11-20T15:00:00Z' }), party_name: 'Tallgrass Supply Co.', signer_name: 'Lena Park' },
      { ...row('d2', 'party:c-a', 'signed', { signed_at: '2026-11-22' }), party_name: 'Tallgrass Supply Co.', signer_printed_name: 'Lena A. Park', signer_name: 'Lena Park' },
      { ...row('d3', 'party:c-b', 'sent', { sent_at: '2026-11-18T15:00:00Z' }), party_name: 'Example Pipe & Valve', signer_name: 'Lee Example' },
      { ...row('d4', 'party:c-b', 'sent', { sent_at: '2026-11-24T15:00:00Z', signer_last_viewed_at: '2026-11-25T01:00:00Z' }), party_name: 'Example Pipe & Valve', signer_name: 'Lee Example' },
    ])
    expect(holders).toEqual([
      { key: 'party:c-a', name: 'Tallgrass Supply Co.', who: 'Lena A. Park', chip: 'signed Nov 22', signed: true },
      { key: 'party:c-b', name: 'Example Pipe & Valve', who: 'Lee Example', chip: 'sent Nov 24, opened, not signed', signed: false },
    ])
  })

  it('names a holder by what the paper kept: the party, else whoever signs, and a sub by their own name', () => {
    const holders = siteOtherHolders([
      { ...row('d1', 'party:c-a', 'sent'), party_name: ' ', signer_name: 'Noor Haddad' },
      { ...row('d2', 'Sample Tile Crew', 'signed', { signed_at: '2026-11-21' }), signer_name: 'Lee Tran' },
      { ...row('d3', 'party:c-z', 'sent') },
    ])
    expect(holders.map((h) => `${h.name} | ${h.who} | ${h.chip}`)).toEqual(['Sample Tile Crew | Lee Tran | signed Nov 21', 'A company |  | sent, never opened', 'Noor Haddad |  | sent, never opened'])
  })

  it('the day a copy went is the company’s own day, not the day in UTC', () => {
    const [h] = siteOtherHolders([{ ...row('d1', 'party:c-a', 'sent', { sent_at: '2026-11-21T03:30:00Z' }), party_name: 'Tallgrass Supply Co.' }])
    expect(h!.chip).toBe('sent Nov 20, never opened')
  })

  it('a draft and a paper with no holder are no row', () => {
    expect(siteOtherHolders([row('d1', 'party:c-a', 'unsent'), row('d2', ' ', 'signed')])).toEqual([])
  })

  it('the words pass the plain-words rules', () => {
    for (const w of [SITE_ASK_WORDS.others, SITE_ASK_WORDS.othersLead, SITE_ASK_WORDS.othersUnread]) expect(plainWordsFailures(w), w).toEqual([])
  })
})
