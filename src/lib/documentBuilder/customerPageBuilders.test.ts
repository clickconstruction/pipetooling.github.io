import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { customerBuildersFrom, customerBuilderWords, gcPicksPress, placeCustomerBuilders, samePicks, type CustomerBuilder, type GcPicksState } from './customerPageBuilders'
import { parsePaperDef } from './definition'
import { startSettings, withPaperOff, withTopic } from './documentBuilder'
import { SECRECY_PAPER_FIXTURE } from './secrecyPaper.fixture'

/** A builder as the customer portal answers it. Every name is made up, and the contents are the placeholder fixture. */
const sent = (over: Record<string, unknown> = {}) => ({ sendId: 's1', builderKey: 'sub-nda', aboutJobId: null, aboutJob: null, revision: 2, contents: JSON.parse(JSON.stringify(SECRECY_PAPER_FIXTURE)), openedOn: null, opened: false, changed: false, ...over })
const builder = (over: Partial<CustomerBuilder> = {}): CustomerBuilder => ({ ...(customerBuildersFrom([sent()])[0] as CustomerBuilder), ...over })

describe('the builders out of the customer portal\u2019s answer', () => {
  it('reads each one sent, with the job it is about and the paper as published', () => {
    const got = customerBuildersFrom([sent(), sent({ sendId: 's2', aboutJobId: 'j1', aboutJob: ' Pike Street clinic · Job 1180 ', openedOn: '2026-11-21', opened: true })])
    expect(got).toHaveLength(2)
    expect(got[0]).toMatchObject({ sendId: 's1', builderKey: 'sub-nda', aboutJobId: null, aboutJob: null, revision: 2, openedOn: null, opened: false, changed: false })
    expect(got[0]?.def.title).toBe(SECRECY_PAPER_FIXTURE.title)
    expect(got[1]).toMatchObject({ aboutJobId: 'j1', aboutJob: 'Pike Street clinic · Job 1180', openedOn: '2026-11-21', opened: true })
  })

  it('reads none from an older function, and never half a builder', () => {
    expect(customerBuildersFrom(undefined)).toEqual([])
    expect(customerBuildersFrom('builders')).toEqual([])
    expect(customerBuildersFrom([null, {}, sent({ sendId: '' }), sent({ revision: '2' }), sent({ contents: { title: 'Not a whole paper' } })])).toEqual([])
    // A job's label with no job id is dropped: the builder sits with all their jobs.
    expect(customerBuildersFrom([sent({ aboutJob: 'A label with no job' })])[0]).toMatchObject({ aboutJobId: null, aboutJob: null })
    expect(customerBuildersFrom([sent({ openedOn: 'yesterday' })])[0]?.openedOn).toBeNull()
  })
})

describe('where a builder sits on a GC\u2019s page', () => {
  const all = builder({ sendId: 'a' })
  const pike = builder({ sendId: 'p', aboutJobId: 'j1', aboutJob: 'Pike Street clinic · Job 1180' })
  const harbor = builder({ sendId: 'h', aboutJobId: 'j2', aboutJob: 'Harbor annex · Job 1204' })

  it('is at the top when it is about all their jobs, and under its job when it is about one', () => {
    const placed = placeCustomerBuilders([pike, all, harbor], ['j1', 'j2'])
    expect(placed.top).toEqual([all])
    expect(placed.byJob).toEqual([
      { jobId: 'j1', job: 'Pike Street clinic · Job 1180', builders: [pike] },
      { jobId: 'j2', job: 'Harbor annex · Job 1204', builders: [harbor] },
    ])
  })

  it('keeps the page\u2019s own order of jobs, and puts a job the page does not list after, by its label', () => {
    expect(placeCustomerBuilders([pike, harbor], ['j2', 'j1']).byJob.map((j) => j.jobId)).toEqual(['j2', 'j1'])
    expect(placeCustomerBuilders([pike, harbor]).byJob.map((j) => j.jobId)).toEqual(['j2', 'j1'])
    expect(placeCustomerBuilders([pike, harbor], ['j1']).byJob.map((j) => j.jobId)).toEqual(['j1', 'j2'])
    expect(placeCustomerBuilders([])).toEqual({ top: [], byJob: [] })
  })
})

describe('the words of a builder\u2019s block', () => {
  it('speaks of all their jobs, or of this job', () => {
    expect(customerBuilderWords(builder(), 'Made-up Plumbing')).toEqual({
      title: 'Secrecy on your jobs',
      chip: { tone: 'new', words: 'New' },
      says: 'See how Made-up Plumbing binds the people it brings onto your jobs. Pick a level and read what it asks.',
      open: 'Open the Sub NDA builder',
      close: 'Close the builder',
      fine: 'You can look. Nothing is sent.',
    })
    const job = customerBuilderWords(builder({ aboutJobId: 'j1' }), 'Made-up Plumbing')
    expect(job.title).toBe('Secrecy on this job')
    expect(job.says).toBe('See how Made-up Plumbing binds the people it brings onto this job. Pick a level and read what it asks.')
  })

  it('is new until they open it, says the day they did, and says it changed after a newer revision', () => {
    const opened = customerBuilderWords(builder({ opened: true, openedOn: '2026-11-21' }), 'Made-up Plumbing')
    expect(opened.chip).toBeNull()
    expect(opened.fine).toBe('You opened this on Nov 21. You can look. Nothing is sent.')
    expect(customerBuilderWords(builder({ opened: false, changed: true, openedOn: '2026-11-21' }), 'Made-up Plumbing').chip).toEqual({ tone: 'changed', words: 'Changed since you opened it' })
  })

  it('reads in plain words', () => {
    const w = customerBuilderWords(builder({ opened: true, openedOn: '2026-11-21' }), 'a company')
    expect([w.title, w.says, w.open, w.close, w.fine, 'Changed since you opened it'].flatMap((t) => plainWordsFailures(t))).toEqual([])
  })
})

describe('a builder that lets a GC send their picks (step 10)', () => {
  it('is to look at when an older function says nothing of picks, and never keeps a day without the switch', () => {
    expect(customerBuildersFrom([sent()])[0]).toMatchObject({ canSendPicks: false, picksSentOn: null })
    expect(customerBuildersFrom([sent({ canSendPicks: 'yes', picksSentOn: '2026-11-24' })])[0]).toMatchObject({ canSendPicks: false, picksSentOn: null })
    expect(customerBuildersFrom([sent({ canSendPicks: true })])[0]).toMatchObject({ canSendPicks: true, picksSentOn: null })
    expect(customerBuildersFrom([sent({ canSendPicks: true, picksSentOn: '2026-11-24' })])[0]).toMatchObject({ canSendPicks: true, picksSentOn: '2026-11-24' })
    expect(customerBuildersFrom([sent({ canSendPicks: true, picksSentOn: 'last week' })])[0]?.picksSentOn).toBeNull()
  })

  it('says they can send their picks at the end, and the day they last did', () => {
    expect(customerBuilderWords(builder({ canSendPicks: true }), 'Made-up Plumbing').fine).toBe('You can send your picks to Made-up Plumbing at the end. Nothing is set until they confirm.')
    expect(customerBuilderWords(builder({ canSendPicks: true, opened: true, openedOn: '2026-11-21', picksSentOn: '2026-11-24' }), 'Made-up Plumbing').fine).toBe(
      'You opened this on Nov 21. You sent your picks on Nov 24. You can send your picks to Made-up Plumbing at the end. Nothing is set until they confirm.',
    )
    // The words a look-only builder reads are as they were.
    expect(customerBuilderWords(builder({ canSendPicks: false, picksSentOn: '2026-11-24' }), 'Made-up Plumbing').fine).toBe('You can look. Nothing is sent.')
  })
})

describe('the last press of the walk on a GC\u2019s page', () => {
  const parsed = parsePaperDef(JSON.parse(JSON.stringify(SECRECY_PAPER_FIXTURE)))
  if (!parsed.ok) throw new Error('the fixture is not a paper')
  const def = parsed.def
  const start = startSettings(def)
  const moved = withTopic(def, start, 'photos', 'gov')
  const idle: GcPicksState = { kind: 'idle' }

  it('names who the picks go to, and says nothing is set by it', () => {
    expect(gcPicksPress(idle, start, 'Made-up Plumbing')).toEqual({ label: 'Send these picks to Made-up Plumbing', dead: false, note: 'Nothing is set until Made-up Plumbing confirms.' })
    expect(gcPicksPress(idle, start, '  ').label).toBe('Send these picks to our company')
  })

  it('leaves a paper that is off to the walk\u2019s own dead press', () => {
    for (const state of [idle, { kind: 'sending' }, { kind: 'failed', said: null }, { kind: 'sent', sentOn: '2026-11-28', picks: start }] as GcPicksState[]) expect(gcPicksPress(state, withPaperOff(start), 'Made-up Plumbing')).toEqual({})
  })

  it('is dead while it sends', () => {
    expect(gcPicksPress({ kind: 'sending' }, start, 'Made-up Plumbing')).toMatchObject({ label: 'Sending your picks\u2026', dead: true })
  })

  it('after a send is dead until a pick changes, and then says these ones go too', () => {
    const sent: GcPicksState = { kind: 'sent', sentOn: '2026-11-28', picks: start }
    expect(gcPicksPress(sent, start, 'Made-up Plumbing')).toEqual({ label: 'Send these picks to Made-up Plumbing', dead: true, note: 'Sent on Nov 28. Made-up Plumbing will read your picks. Nothing is set until Made-up Plumbing confirms.' })
    expect(gcPicksPress(sent, moved, 'Made-up Plumbing')).toEqual({ label: 'Send these picks to Made-up Plumbing', dead: false, note: 'You sent other picks on Nov 28. This sends these ones too. Nothing is set until Made-up Plumbing confirms.' })
    // A send whose day the function did not say still reads.
    expect(gcPicksPress({ kind: 'sent', sentOn: null, picks: start }, start, 'Made-up Plumbing').note).toBe('Sent. Made-up Plumbing will read your picks. Nothing is set until Made-up Plumbing confirms.')
  })

  it('after a failure says the picks were not sent, with the reason when the page knows it, and can be pressed again', () => {
    expect(gcPicksPress({ kind: 'failed', said: null }, start, 'Made-up Plumbing')).toEqual({ label: 'Send these picks to Made-up Plumbing', dead: false, note: 'Your picks were not sent.' })
    expect(gcPicksPress({ kind: 'failed', said: 'This builder changed since you opened it. Reload the page to see the new one.' }, start, 'Made-up Plumbing').note).toBe('This builder changed since you opened it. Reload the page to see the new one. Your picks were not sent.')
  })

  it('knows the same picks from other picks', () => {
    expect(samePicks(start, JSON.parse(JSON.stringify(start)))).toBe(true)
    expect(samePicks(start, moved)).toBe(false)
    expect(samePicks(start, withPaperOff(start))).toBe(false)
    expect(samePicks(start, { ...start, topics: { ...start.topics, extra: 'gov' } })).toBe(false)
  })

  it('reads in plain words', () => {
    const lines = [
      gcPicksPress(idle, start, 'a company'),
      gcPicksPress({ kind: 'sending' }, start, 'a company'),
      gcPicksPress({ kind: 'sent', sentOn: '2026-11-28', picks: start }, start, 'a company'),
      gcPicksPress({ kind: 'sent', sentOn: '2026-11-28', picks: start }, moved, 'a company'),
      gcPicksPress({ kind: 'failed', said: null }, start, 'a company'),
    ].flatMap((p) => [p.label ?? '', p.note ?? ''])
    lines.push(customerBuilderWords(builder({ canSendPicks: true, opened: true, openedOn: '2026-11-21', picksSentOn: '2026-11-24' }), 'a company').fine)
    expect(lines.flatMap((t) => plainWordsFailures(t))).toEqual([])
  })
})
