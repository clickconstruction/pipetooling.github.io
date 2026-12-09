import { describe, expect, it } from 'vitest'
import { buildCountTiles } from './countTiles'
import { buildDevelopmentLook, type DevelopmentLookOptions } from './developmentLook'
import {
  DEVELOPMENT_PAGE_NAME,
  DEVELOPMENT_PAGE_PRESS,
  DEVELOPMENT_WINDOW_Z,
  developmentClosedWords,
  developmentEmptyWords,
  developmentLineTitle,
  developmentPageHref,
  developmentWindowAskFor,
  developmentWindowFace,
  developmentWindowSecrecyChip,
  DEVELOPMENT_LINE_LABEL,
  isDevelopmentClosedError,
  isOnDevelopmentPage,
  isPlainPress,
} from './developmentWindow'
import { developmentLinkPress, onDevelopmentWindowAsk, openDevelopmentFromWindow, openDevelopmentWindow } from './developmentWindowDoor'
import type { DevelopmentPageData } from './fetchDevelopmentPage'
import { headCounts, type MemberBid, type MemberJob } from './overview'
import { DEVELOPMENT_NOT_HERE_WORDS } from './readDoor'
import { plainWordsFailures } from '../plainWords'
import { SITE_SECRECY_WORDS } from '../addresses/siteSecrecy'

function bid(over: Partial<MemberBid> & { id: string }): MemberBid {
  return {
    bid_number: '599', project_name: 'ZZ Test tunnel', address: '1 ZZ Test Trl', customer_id: null, estimator_id: 'u-est', account_manager_id: null, development_id: 'dev-zz',
    outcome: null, outcome_at: null, bid_value: null, agreed_value: null, priced_revenue_usd: null, bid_date_sent: '2026-10-01', bid_due_date: null, estimated_job_start_date: null,
    plans_link: null, design_drawing_plan_date: null, gc_contact_name: null, gc_contact_phone: null, gc_contact_email: null, created_at: '2026-09-01T00:00:00Z', updated_at: null,
    working_board_archived_at: null, service_type_id: null, last_contact: null, ...over,
  }
}
function job(over: Partial<MemberJob> & { id: string }): MemberJob {
  return {
    hcp_number: '956', click_number: null, job_name: 'ZZ Test tunnel', job_address: '1 ZZ Test Trl', customer_id: null, customer_name: null, gc_customer_id: null, development_id: 'dev-zz', bid_id: 'b1',
    status: 'billed', revenue: null, payments_made: null, last_work_date: '2026-10-20', last_bill_date: null, job_plans_link: null, created_at: '2026-09-02T00:00:00Z', updated_at: null, service_type_id: null, ...over,
  }
}
function data(over: Partial<DevelopmentPageData> = {}): DevelopmentPageData {
  return {
    development: { id: 'dev-zz', name: 'ZZ Test development', gc_customer_id: null, city: 'Neeses', notes: null, archived_at: null, created_at: '2026-08-01T00:00:00Z' },
    gcCustomer: null,
    customer: null,
    customers: [],
    historyEntries: [],
    customerContacts: [],
    inIt: { bids: [], jobs: [] },
    atAddress: { bids: [], jobs: [] },
    requests: [],
    submissionEntries: [],
    bidChanges: [],
    statusEvents: [],
    invoices: [],
    payments: [],
    threadNotes: [],
    bidNotes: [],
    teamMembers: [],
    names: new Map([['u-est', 'Dana']]),
    paySpeed: null,
    twinUserIds: new Set<string>(),
    ...over,
  }
}
const NOW = Date.parse('2026-11-28T12:00:00Z')
const money = (n: number) => `$${n.toLocaleString('en-US')}`
function opts(door: DevelopmentLookOptions['door']): DevelopmentLookOptions {
  return { door, bidLabel: (b) => `b${b.bid_number}`, jobLabel: (j) => `J${j.hcp_number}`, money, shortDay: (iso) => iso.slice(5, 10), nowMs: NOW, todayYmd: '2026-11-28' }
}

describe('who may ask for the window', () => {
  it('a bid with a development hands its id and its name', () => {
    expect(developmentWindowAskFor({ development: { id: 'dev-zz', name: '  ZZ Test development ' } })).toEqual({ id: 'dev-zz', name: 'ZZ Test development' })
  })
  it('a development with no name still opens, under the dash the row prints', () => {
    expect(developmentWindowAskFor({ development: { id: 'dev-zz', name: null } })).toEqual({ id: 'dev-zz', name: '—' })
  })
  it('a bid with no development asks for nothing, so its row draws no press', () => {
    expect(developmentWindowAskFor({ development: null })).toBeNull()
    expect(developmentWindowAskFor({})).toBeNull()
  })
})

describe('the door to the page', () => {
  it('the press names the page by its own name and goes to its address', () => {
    expect(DEVELOPMENT_PAGE_PRESS).toBe('Open the Development page')
    expect(developmentPageHref('dev-zz')).toBe('/developments/dev-zz')
  })
  it('the house line says what the press opens', () => {
    expect(developmentLineTitle('ZZ Test development')).toBe('Open ZZ Test development: its bids and jobs, the counts and what changed last')
  })
  it('the Bid window on the development’s own page opens no window over it', () => {
    expect(isOnDevelopmentPage('/developments/dev-zz', 'dev-zz')).toBe(true)
    expect(isOnDevelopmentPage('/developments/dev-zz/', 'dev-zz')).toBe(true)
    expect(isOnDevelopmentPage('/developments/other', 'dev-zz')).toBe(false)
    expect(isOnDevelopmentPage('/bids', 'dev-zz')).toBe(false)
  })
  it('stands above the dock and under the Bid window and the Job window', () => {
    // The dock is at 700 (`DISPATCH_MODE_FOOTER_Z_INDEX`); `check:window-z` holds the same line in CI.
    expect(DEVELOPMENT_WINDOW_Z).toBeGreaterThan(700)
    expect(DEVELOPMENT_WINDOW_Z).toBeLessThan(1000)
  })
})

describe('the ask travels by the door', () => {
  it('with no host listening the caller is told, so it can go to the page', () => {
    expect(openDevelopmentWindow({ id: 'dev-zz', name: 'ZZ Test development' })).toBe(false)
  })
  it('a host hears the ask until it stops listening', () => {
    const heard: string[] = []
    const stop = onDevelopmentWindowAsk((ask) => heard.push(ask.id))
    expect(openDevelopmentWindow({ id: 'dev-zz', name: 'ZZ Test development' })).toBe(true)
    stop()
    expect(openDevelopmentWindow({ id: 'dev-two', name: 'Another' })).toBe(false)
    expect(heard).toEqual(['dev-zz'])
  })
})

describe('a house line that is a link (the Pipeline’s)', () => {
  const press = (over: Partial<{ button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => {
    const e = { ...over, stopped: 0, prevented: 0, stopPropagation() { this.stopped += 1 }, preventDefault() { this.prevented += 1 } }
    return e
  }
  it('a plain press is the window’s, and a press for a new tab is the link’s', () => {
    expect(isPlainPress({})).toBe(true)
    expect(isPlainPress({ button: 0 })).toBe(true)
    expect(isPlainPress({ button: 1 })).toBe(false)
    expect(isPlainPress({ metaKey: true })).toBe(false)
    expect(isPlainPress({ ctrlKey: true })).toBe(false)
    expect(isPlainPress({ shiftKey: true })).toBe(false)
    expect(isPlainPress({ altKey: true })).toBe(false)
  })
  it('the row never hears the press, the window opens and the link does not go', () => {
    const heard: string[] = []
    const stop = onDevelopmentWindowAsk((ask) => heard.push(ask.id))
    const plain = press()
    developmentLinkPress({ id: 'dev-zz', name: 'ZZ Test development' })(plain)
    const newTab = press({ metaKey: true })
    developmentLinkPress({ id: 'dev-zz', name: 'ZZ Test development' })(newTab)
    stop()
    expect(heard).toEqual(['dev-zz'])
    expect([plain.stopped, plain.prevented]).toEqual([1, 1])
    expect([newTab.stopped, newTab.prevented]).toEqual([1, 0])
  })
  it('with no host listening the link goes to the page', () => {
    const plain = press()
    developmentLinkPress({ id: 'dev-zz', name: 'ZZ Test development' })(plain)
    expect([plain.stopped, plain.prevented]).toEqual([1, 0])
  })
  it('its name for the click log and a screen reader never names the site', () => {
    expect(DEVELOPMENT_LINE_LABEL).toBe('Open the development in a window')
  })
})

describe('a house line inside the Bid window or the Job window', () => {
  const ask = { id: 'dev-zz', name: 'ZZ Test development' }
  it('opens the Development window and goes nowhere', () => {
    const heard: string[] = []
    const went: string[] = []
    const stop = onDevelopmentWindowAsk((a) => heard.push(a.id))
    openDevelopmentFromWindow(ask, '/jobs', (href) => went.push(href))
    stop()
    expect(heard).toEqual(['dev-zz'])
    expect(went).toEqual([])
  })
  it('on the development’s own page it opens nothing: the page is already under the window that closed', () => {
    const heard: string[] = []
    const went: string[] = []
    const stop = onDevelopmentWindowAsk((a) => heard.push(a.id))
    openDevelopmentFromWindow(ask, '/developments/dev-zz', (href) => went.push(href))
    stop()
    expect(heard).toEqual([])
    expect(went).toEqual([])
  })
  it('with no host listening it goes to the page', () => {
    const went: string[] = []
    openDevelopmentFromWindow(ask, '/jobs', (href) => went.push(href))
    expect(went).toEqual(['/developments/dev-zz'])
  })
})

describe('the four faces', () => {
  it('reads until the rows come', () => {
    expect(developmentWindowFace({ failed: false, closed: false, look: null })).toBe('reading')
  })
  it('a development the reader may not read is its own face, ahead of a failure', () => {
    expect(developmentWindowFace({ failed: false, closed: true, look: null })).toBe('closed')
    expect(developmentWindowFace({ failed: true, closed: true, look: null })).toBe('closed')
  })
  it('a read that failed draws the failure', () => {
    expect(developmentWindowFace({ failed: true, closed: false, look: null })).toBe('failed')
  })
  it('a development with nothing in it is not a look', () => {
    expect(developmentWindowFace({ failed: false, closed: false, look: { empty: true } })).toBe('empty')
    expect(developmentWindowFace({ failed: false, closed: false, look: { empty: false } })).toBe('look')
  })

  it('the row that did not come and a refusal are a closed door, and a lost signal is not', () => {
    expect(isDevelopmentClosedError(new Error(`${DEVELOPMENT_NOT_HERE_WORDS} It may have been deleted, or it belongs to another company.`))).toBe(true)
    expect(isDevelopmentClosedError({ code: '42501', message: 'permission denied for table developments' })).toBe(true)
    expect(isDevelopmentClosedError(new Error('read the development: not allowed'))).toBe(true)
    expect(isDevelopmentClosedError(new Error('Failed to fetch'))).toBe(false)
    expect(isDevelopmentClosedError({ code: '57014', message: 'canceling statement due to statement timeout' })).toBe(false)
    expect(isDevelopmentClosedError(null)).toBe(false)
  })

  it('the closed and the empty words are plain words and name the development', () => {
    const closed = developmentClosedWords('ZZ Test development')
    expect(closed).toContain('ZZ Test development does not open for you.')
    expect(plainWordsFailures(closed)).toEqual([])
    const empty = developmentEmptyWords('ZZ Test development')
    expect(empty.main).toBe('Nothing in ZZ Test development yet.')
    expect(plainWordsFailures(`${empty.main} ${DEVELOPMENT_PAGE_PRESS} ${empty.tail}`)).toEqual([])
  })
})

describe('the chip Secrecy is on in the head (punch list #439, finding 22)', () => {
  it('draws while the site is on, for whoever reads the block on the page', () => {
    for (const face of ['reading', 'failed', 'empty', 'look'] as const) expect(developmentWindowSecrecyChip({ canRead: true, on: true, face })).toBe(true)
  })

  it('draws nothing while the site is off, or for a reader the block is not drawn for', () => {
    expect(developmentWindowSecrecyChip({ canRead: true, on: false, face: 'look' })).toBe(false)
    expect(developmentWindowSecrecyChip({ canRead: false, on: true, face: 'look' })).toBe(false)
  })

  it('draws nothing on the closed face, which says only that the development does not open', () => {
    expect(developmentWindowSecrecyChip({ canRead: true, on: true, face: 'closed' })).toBe(false)
  })

  it('its hover words are plain words and name the page', () => {
    expect(plainWordsFailures(SITE_SECRECY_WORDS.windowChipTitle)).toEqual([])
    expect(SITE_SECRECY_WORDS.windowChipTitle).toContain(DEVELOPMENT_PAGE_NAME)
  })
})

describe('the look, built from the page’s read', () => {
  it('a development with no bid and no job is empty', () => {
    const look = buildDevelopmentLook(data(), opts('office'))
    expect(look.empty).toBe(true)
    expect(look.pieces).toEqual([])
    expect(look.lines).toEqual([])
  })

  it('draws the development’s own pieces, never the records at its address that are not in it', () => {
    const look = buildDevelopmentLook(data({ inIt: { bids: [bid({ id: 'b1' })], jobs: [job({ id: 'j1' })] }, atAddress: { bids: [bid({ id: 'b9', bid_number: '900' })], jobs: [] } }), opts('office'))
    expect(look.empty).toBe(false)
    expect(look.members.bids.map((b) => b.id)).toEqual(['b1'])
    expect(look.pieces).toHaveLength(1)
    expect(look.pieces[0]?.bid?.id).toBe('b1')
    expect(look.pieces[0]?.job?.id).toBe('j1')
  })

  it('the tiles are the page’s tiles: five with the money for the office, three with no dollar for an estimator', () => {
    const d = data({ inIt: { bids: [bid({ id: 'b1', bid_value: 42000 })], jobs: [job({ id: 'j1', revenue: 5000, payments_made: 3000 })] } })
    const office = buildDevelopmentLook(d, opts('office'))
    expect(office.tiles.map((t) => t.key)).toEqual(['waiting', 'bids', 'jobs', 'bidUndecided', 'openOnBills'])
    expect(office.tiles.find((t) => t.key === 'bidUndecided')?.value).toBe('$42,000')
    expect(office.tiles.find((t) => t.key === 'openOnBills')?.value).toBe('$2,000')
    const overview = buildDevelopmentLook(d, opts('overview'))
    expect(overview.tiles.map((t) => t.key)).toEqual(['waiting', 'bids', 'jobs'])
    expect(JSON.stringify(overview.tiles)).not.toContain('$')
  })

  it('lists the site’s change orders as the page does: the tile, a tag on the piece and lines in History, with no press on a row (punch list #491)', () => {
    const changeOrders = [
      { id: 'co1', estimate_number: 315, title: 'Change order', status: 'customer_accepted', total_cents: 465000, created_at: '2026-11-20T16:00:00Z', sent_at: '2026-11-21T16:00:00Z', acceptor_consented_at: '2026-11-24T15:00:00Z', acceptor_printed_name: 'Marla Quist', customer_email: null, job_ledger_id: null, bid_id: 'b1', change_order_fields: { description_of_change: 'Lav faucets to the owner’s pick' }, customer_attachment_url: null },
    ]
    const d = data({ inIt: { bids: [bid({ id: 'b1' })], jobs: [job({ id: 'j1', bid_id: 'b1' })] }, changeOrders })
    const look = buildDevelopmentLook(d, { ...opts('office'), seesSiteMoney: true })
    expect(look.tiles.map((t) => t.key)).toEqual(['waiting', 'changeOrders', 'bids', 'jobs', 'bidUndecided', 'openOnBills'])
    expect(look.tiles.find((t) => t.key === 'changeOrders')).toMatchObject({ value: '1 needs you', sub: '1 signed, not on the job', tone: 'amber' })
    expect(look.changeOrders.list.lines.map((l) => [l.stateWord, l.press])).toEqual([['Signed', null]])
    expect([...look.changeOrderTags.values()]).toEqual([{ count: 1, needsYou: 1, words: '1 CO · 1 needs you' }])
    const lines = look.lines.filter((l) => l.kind === 'change_order')
    expect(lines.map((l) => l.verb)).toEqual(['Change order signed', 'Change order sent', 'Change order written'])
    expect(lines[0]?.detail).toContain('+$4,650')
    // An estimator reads the rows and the tile, with no dollar anywhere.
    const overview = buildDevelopmentLook(d, opts('overview'))
    expect(overview.tiles.map((t) => t.key)).toEqual(['waiting', 'changeOrders', 'bids', 'jobs'])
    expect(JSON.stringify(overview.tiles)).not.toContain('$')
    expect(JSON.stringify(overview.lines.filter((l) => l.kind === 'change_order'))).not.toContain('$')
  })

  it('carries the GC desk’s change orders on the site’s jobs, with a price for the GC money team alone (punch list #491, PR 6)', () => {
    const gcDeskChangeOrders = {
      projects: [{ id: 'p1', billing_job_id: 'j1' }],
      rows: [{ id: 'g1', project_id: 'p1', number: 2, description: 'Owner adds a dog wash station', status: 'sent', sent_on: '2026-12-05', answered_on: null, days: 6, price: 18400 }],
    }
    const d = data({ inIt: { bids: [bid({ id: 'b1' })], jobs: [job({ id: 'j1', bid_id: 'b1' })] }, gcDeskChangeOrders })
    const money = buildDevelopmentLook(d, { ...opts('office'), seesGcMoney: true })
    expect(money.gcDeskChangeOrders.lines.map((l) => [l.key, l.priceCents, l.href])).toEqual([['gc:g1', 1840000, '/gc?changes=p1']])
    expect(money.gcDeskChangeOrders.leads.get('gc:g1')).toBeTruthy()
    const office = buildDevelopmentLook(d, opts('office'))
    expect(office.gcDeskChangeOrders.lines.map((l) => [l.priceCents, l.href])).toEqual([[null, '/gc?focus=p1']])
    // A reader who is not on the GC office team was served none, and the look holds none.
    expect(buildDevelopmentLook(data({}), opts('office')).gcDeskChangeOrders.lines).toEqual([])
  })

  it('a robot’s shadow bid is marked and left out of the counts', () => {
    const look = buildDevelopmentLook(data({ inIt: { bids: [bid({ id: 'b1' }), bid({ id: 'b2', bid_number: '600', estimator_id: 'u-robot' })], jobs: [] }, twinUserIds: new Set(['u-robot']) }), opts('office'))
    expect([...look.shadowBidIds]).toEqual(['b2'])
    expect(look.tiles.find((t) => t.key === 'bids')?.value).toBe(1)
    expect(look.pieces).toHaveLength(2)
  })

  it('the head names the GC before the customer, the shared address and the estimator', () => {
    const look = buildDevelopmentLook(data({ inIt: { bids: [bid({ id: 'b1' })], jobs: [] }, gcCustomer: { id: 'c-gc', name: 'ZZ Test GC' }, customer: { id: 'c1', name: 'ZZ Test customer', contact_info: null } }), opts('office'))
    expect(look.who).toEqual({ name: 'ZZ Test GC', customerId: 'c1' })
    expect(look.address).toContain('1 ZZ Test Trl')
    expect(look.city).toBe('Neeses')
    expect(look.people.estimating).toEqual(['Dana'])
    expect(look.name).toBe('ZZ Test development')
    expect(look.archived).toBe(false)
  })

  it('History holds the records’ moves and the lines people kept, newest first', () => {
    const look = buildDevelopmentLook(
      data({
        inIt: { bids: [bid({ id: 'b1' })], jobs: [job({ id: 'j1' })] },
        statusEvents: [{ id: 's1', job_id: 'j1', changed_at: '2026-10-05T15:00:00Z', from_status: 'waiting', to_status: 'working', changed_by_user_id: 'u-est' }],
        historyEntries: [{ id: 'h1', developmentId: 'dev-zz', about: { kind: 'site' }, happenedAt: '2026-11-11T18:00:00Z', source: 'note', body: 'Checked the gauges.', byUserId: 'u-est', byName: 'Dana', via: 'app', agentLabel: null, createdAt: '2026-11-11T18:00:00Z' }],
      }),
      opts('office'),
    )
    expect(look.lines.length).toBeGreaterThanOrEqual(2)
    expect(look.lines[0]?.id).toBe('history:h1')
    const stamps = look.lines.map((l) => l.at)
    expect([...stamps].sort().reverse()).toEqual(stamps)
    // A line about a job carries the job, so its press opens the Job window as on the page.
    expect(look.lines.some((l) => l.about.kind === 'job' && l.about.id === 'j1')).toBe(true)
  })

  it('a tied mail draws its line with no door to Messages, and a mail read that failed says why', () => {
    const look = buildDevelopmentLook(
      data({
        inIt: { bids: [bid({ id: 'b1' })], jobs: [] },
        tiedMail: [{ id: 'm1', contact_id: 'ct1', bid_id: 'b1', jobs_ledger_id: null, direction: 'in', who_user_id: null, who_text: 'gc@example.com', at: '2026-11-20T10:00:00Z', subject: 'Plans', body: 'See attached.', gmail_id: 'g1' }],
        mailContacts: [{ id: 'ct1', kind: 'customer', name: 'ZZ Test GC', goes_by: null }],
        tiedMailError: 'The mail could not be read.',
      }),
      opts('office'),
    )
    const mail = look.lines.find((l) => l.kind === 'mail')
    expect(mail).toBeTruthy()
    expect(mail?.threadHref).toBeUndefined()
    expect(mail?.mail).toBeUndefined()
    expect(look.mailError).toBe('The mail could not be read.')
  })
})

describe('the count tiles’ words, shared with the page', () => {
  const counts = headCounts({ bids: [bid({ id: 'b1', bid_value: 42000 })], jobs: [job({ id: 'j1', revenue: 5000, payments_made: 3000 })] }, [], NOW)
  it('the fifth tile reads Open on bills, or what is not yet billed when no bill is open', () => {
    const open = buildCountTiles({ counts, unbilled: null, door: 'office', money })
    expect(open[4]).toEqual({ key: 'openOnBills', cap: 'Open on bills', tone: 'green', value: '$2,000', sub: 'billed, not yet paid' })
    const unbilled = buildCountTiles({ counts, unbilled: { cap: 'Not yet billed', value: '$9,000', sub: '2 jobs with money left' }, door: 'office', money })
    expect(unbilled[4]).toEqual({ key: 'openOnBills', cap: 'Not yet billed', tone: 'amber', value: '$9,000', sub: '2 jobs with money left' })
  })
  it('the waiting tile says Nothing with no question open', () => {
    const tiles = buildCountTiles({ counts, unbilled: null, door: 'overview', money })
    expect(tiles[0]).toEqual({ key: 'waiting', cap: 'Waiting', tone: undefined, value: 'Nothing', sub: 'on the office' })
    expect(tiles[1]).toEqual({ key: 'bids', cap: 'Bids', value: 1, sub: '1 sent · 1 undecided' })
    expect(tiles[2]).toEqual({ key: 'jobs', cap: 'Jobs', value: 1, sub: '1 open · 0 working' })
  })
})
