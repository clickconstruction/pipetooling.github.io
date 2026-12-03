import { describe, expect, it } from 'vitest'
import { plainWordsFailures } from '../plainWords'
import { plainSentence } from '../valuesInPlace'
import {
  OVERVIEW_INTRO,
  bandShare,
  buildOverview,
  foldDeckCounts,
  foldHiringCounts,
  isNextStep,
  identifyFacts,
  sumPermitCounts,
  throughRatio,
  weekParts,
  type OverviewCounts,
  type OverviewDoors,
  type ProspectLite,
} from './funnelOverview'

const NOW = Date.parse('2026-11-28T18:00:00Z')
const ALL: OverviewDoors = { deck: true, permits: true, hiring: true, hiringWhole: true, roll: true, report: true }
const NONE: OverviewCounts = { permits: null, deck: null, subs: null, week: null, roll: null, hiring: null }

const row = (id: string, kind: string, extra: Partial<ProspectLite> = {}): ProspectLite => ({ id, kind, prospect_fit_status: null, company_name: `Company ${id}`, priority: null, ...extra })

describe('throughRatio', () => {
  it('reads how many go in for each one that comes through', () => {
    expect(throughRatio(8000, 80)).toEqual({ kind: 'ratio', text: '100:1' })
    expect(throughRatio(5000, 20)).toEqual({ kind: 'ratio', text: '250:1' })
    expect(throughRatio(4200, 1)).toEqual({ kind: 'ratio', text: '4,200:1' })
  })

  it('keeps one decimal under ten to one', () => {
    expect(throughRatio(26, 10)).toEqual({ kind: 'ratio', text: '2.6:1' })
    expect(throughRatio(7, 7)).toEqual({ kind: 'ratio', text: '1:1' })
  })

  it('says none yet where nothing has come through', () => {
    expect(throughRatio(150, 0)).toEqual({ kind: 'none', text: 'none yet' })
  })

  it('is left off where this step holds nothing, or the next one holds more', () => {
    expect(throughRatio(0, 0)).toBeNull()
    expect(throughRatio(0, 7)).toBeNull()
    expect(throughRatio(4, 150)).toBeNull()
  })
})

describe('bandShare', () => {
  it('is tall for the most and thin for the few, on a log scale', () => {
    expect(bandShare(4200, 4200)).toBe(1)
    expect(bandShare(0, 4200)).toBe(0)
    expect(bandShare(1, 4200)).toBeGreaterThan(0)
    expect(bandShare(1, 4200)).toBeLessThan(0.1)
    expect(bandShare(150, 4200)).toBeGreaterThan(0.5)
    expect(bandShare(5, 0)).toBe(0)
  })
})

describe('foldDeckCounts', () => {
  const prospects = [
    row('c1', 'customer'),
    row('c2', 'customer'),
    row('c3', 'customer', { prospect_fit_status: 'not_a_fit' }),
    row('c4', 'customer', { prospect_fit_status: 'converted' }),
    row('g1', 'gc_lead'),
    row('z1', 'customer', { company_name: 'ZZ Test Builders' }),
    row('s1', 'sub'),
    row('s2', 'sub', { priority: 1 }),
    row('s3', 'sub'),
    row('s4', 'sub', { prospect_fit_status: 'converted' }),
  ]
  const calls = [
    { prospect_id: 'c1', interaction_type: 'answered', created_at: '2026-10-08T17:00:00Z' },
    { prospect_id: 'c1', interaction_type: 'didnt_answer', created_at: '2026-09-01T17:00:00Z' },
    { prospect_id: 'c2', interaction_type: 'didnt_answer', created_at: '2026-11-25T17:00:00Z' },
    { prospect_id: 'c4', interaction_type: 'converted', created_at: '2026-11-26T17:00:00Z' },
    { prospect_id: 's1', interaction_type: 'didnt_answer', created_at: '2026-11-05T17:00:00Z' },
    { prospect_id: 'gone', interaction_type: 'answered', created_at: '2026-11-27T17:00:00Z' },
  ]
  const weekStartMs = Date.parse('2026-11-23T06:00:00Z')

  it('counts the deck, who answered, who landed and the newest call, with the ZZ rows left out', () => {
    const out = foldDeckCounts(prospects, calls, new Set(['s3']), 5, { hideZz: true, weekStartMs })
    expect(out.deck).toEqual({ toCall: 3, answeredBefore: 1, landed: 1, lastCallIso: '2026-11-25T17:00:00Z', onMessages: null })
  })

  it('counts Subs: listed, ranked by a pin or a priority, called, landed, the bench', () => {
    const out = foldDeckCounts(prospects, calls, new Set(['s3']), 5, { hideZz: true, weekStartMs })
    expect(out.subs).toEqual({ listed: 3, ranked: 2, called: 1, answered: 0, landed: 1, bench: 5, lastCallIso: '2026-11-05T17:00:00Z', onMessages: null })
  })

  it('counts the week from its Monday, and leaves out a call on a row that is gone', () => {
    const out = foldDeckCounts(prospects, calls, new Set(), null, { hideZz: true, weekStartMs })
    expect(out.week).toEqual({ calls: 1, answered: 0, landed: 1 })
    expect(out.subs.bench).toBeNull()
  })

  it('counts the people who wait on us on their Messages thread, by lane, when the threads were read', () => {
    const threads = [
      { prospect_id: 'c1', state: 'waiting' },
      { prospect_id: 'g1', state: 'waiting' },
      { prospect_id: 'c2', state: 'done' },
      { prospect_id: 's1', state: 'waiting' },
      { prospect_id: 'z1', state: 'waiting' },
    ]
    const out = foldDeckCounts(prospects, calls, new Set(), null, { hideZz: true, weekStartMs, threads })
    expect(out.deck.onMessages).toBe(2)
    expect(out.subs.onMessages).toBe(1)
  })

  it('shows a dev their ZZ rows', () => {
    expect(foldDeckCounts(prospects, calls, new Set(), null, { hideZz: false, weekStartMs }).deck.toCall).toBe(4)
  })
})

describe('foldHiringCounts', () => {
  it('sorts the cards into the stages and names the three fullest roles on Screen', () => {
    const roles = [
      { id: 'r1', name: 'Plumber' },
      { id: 'r2', name: 'Helper' },
    ]
    const out = foldHiringCounts(
      [
        { status: 'active', role_id: 'r1', created_at: '2026-07-17T12:00:00Z' },
        { status: 'active', role_id: 'r1', created_at: '2026-09-22T12:00:00Z' },
        { status: 'active', role_id: 'r2', created_at: null },
        { status: 'active', role_id: null, created_at: null },
        { status: 'calling', role_id: 'r1', created_at: null },
        { status: 'trial', role_id: 'r2', created_at: null },
        { status: 'hired', role_id: 'r1', created_at: null },
        { status: 'passed', role_id: 'r1', created_at: null },
      ],
      roles,
    )
    expect(out).toEqual({
      screen: 4,
      interview: 1,
      tryout: 1,
      hired: 1,
      byRole: [
        { name: 'Plumber', n: 2 },
        { name: 'Helper', n: 1 },
        { name: 'Unsorted', n: 1 },
      ],
      lastAddedIso: '2026-09-22T12:00:00Z',
    })
  })
})

describe('sumPermitCounts', () => {
  it('adds the cities and keeps the oldest day a permit has waited', () => {
    expect(
      sumPermitCounts([
        { arrived: 3000, skimmed: 9, kept: 3, pursuing: 1, waiting: 200, oldestOn: '2026-11-09' },
        { arrived: 900, skimmed: 3, kept: 1, pursuing: 0, waiting: 110, oldestOn: '2026-11-10' },
        { arrived: 40, skimmed: 0, kept: 0, pursuing: 0, waiting: 0, oldestOn: '2026-01-01' },
      ]),
    ).toEqual({ onFile: 3940, waiting: 310, oldestWaitingYmd: '2026-11-09', skimmed: 12, investigating: 4, pursuing: 1 })
  })
})

describe('identifyFacts (punch list #464, step 1)', () => {
  it('says the one count until the bands are read', () => {
    expect(identifyFacts(310, null)).toEqual([{ value: '310', words: 'wait on the skim' }])
    expect(identifyFacts(1, null)).toEqual([{ value: '1', words: 'waits on the skim' }])
  })

  it("says the three bands in the skim's own names when they add up to what waits", () => {
    expect(identifyFacts(310, { want: 12, acceptable: 208, not_fit: 90 })).toEqual([
      { value: '12', words: 'We want it' },
      { value: '208', words: 'Acceptable' },
      { value: '90', words: 'Likely not a fit' },
    ])
  })

  it('keeps the one count when the two reads disagree, and when nothing waits', () => {
    expect(identifyFacts(310, { want: 12, acceptable: 208, not_fit: 89 })).toEqual([{ value: '310', words: 'wait on the skim' }])
    expect(identifyFacts(0, { want: 0, acceptable: 0, not_fit: 0 })).toEqual([{ value: '0', words: 'wait on the skim' }])
  })
})

describe('buildOverview', () => {
  const counts: OverviewCounts = {
    permits: { onFile: 4200, waiting: 310, oldestWaitingYmd: '2026-11-09', skimmed: 12, investigating: 4, pursuing: 0 },
    deck: { toCall: 150, answeredBefore: 60, landed: 0, lastCallIso: '2026-10-12T17:58:00Z', onMessages: 2 },
    subs: { listed: 90, ranked: 0, called: 9, answered: 0, landed: 0, bench: 5, lastCallIso: '2026-11-10T17:15:00Z', onMessages: null },
    week: { calls: 0, answered: 0, landed: 0 },
    roll: { licensed: 5000, journeymen: 3100 },
    hiring: { screen: 20, interview: 0, tryout: 0, hired: 2, byRole: [{ name: 'Plumber', n: 10 }], lastAddedIso: '2026-09-15T11:31:00Z' },
  }
  const funnel = (page: ReturnType<typeof buildOverview>, key: string) => page.buckets.flatMap((b) => b.funnels).find((f) => f.key === key)!

  it("draws the skim's wait as three bands on Identify once they are read (punch list #464)", () => {
    const identify = (c: OverviewCounts) => funnel(buildOverview(c, ALL, NOW), 'jobs').steps[0]!
    expect(identify(counts).facts).toEqual([{ value: '310', words: 'wait on the skim' }])
    expect(identify({ ...counts, bands: { want: 10, acceptable: 200, not_fit: 100 } }).facts.map((f) => `${f.value} ${f.words}`)).toEqual(['10 We want it', '200 Acceptable', '100 Likely not a fit'])
    // The box opens the sheet the three counts are read against, a quieter press beside Skim permits (step 2).
    // And Builders, where a name opens the company's page (punch list #465, step 2).
    expect(identify(counts).also).toEqual([
      { label: 'What we want', to: '/prospects?tab=permits&sheet=1' },
      { label: 'See who is building', to: '/prospects?tab=permits&view=builders' },
    ])
    expect(funnel(buildOverview(counts, ALL, NOW), 'jobs').steps[1]!.also).toBeUndefined()
  })

  it('draws Jobs, then Hires and Subs under People, for a person who holds every door', () => {
    const page = buildOverview(counts, ALL, NOW)
    expect(page.buckets.map((b) => [b.heading, b.funnels.map((f) => f.name)])).toEqual([
      ['Jobs', ['Jobs']],
      ['People', ['Hires', 'Subs']],
    ])
    expect(page.hint).toBeNull()
    expect(page.report).toEqual({ label: 'Calling report', to: '/prospects?tab=activity' })
    expect(funnel(page, 'jobs').steps.map((s) => s.count)).toEqual([4200, 4, 150, 0])
    expect(funnel(page, 'hires').steps.map((s) => s.count)).toEqual([5000, 20, 0, 2])
    expect(funnel(page, 'subs').steps.map((s) => s.count)).toEqual([90, 0, 9, 0])
  })

  it('names the one step that most needs a person, and that step’s press is the main one', () => {
    const page = buildOverview(counts, ALL, NOW)
    const jobs = funnel(page, 'jobs')
    expect(plainSentence(jobs.next!.words)).toBe('Next: skim. 310 permits wait, the oldest since Nov 9.')
    expect(isNextStep(jobs, 'identify')).toBe(true)
    expect(isNextStep(jobs, 'contact')).toBe(false)
    expect(plainSentence(funnel(page, 'hires').next!.words)).toBe('Next: advance a candidate. 20 wait on Screen and nobody is in Interview.')
    expect(plainSentence(funnel(page, 'subs').next!.words)).toBe('Next: rank. 90 companies wait and none is ranked.')
  })

  it('moves the Next line down the funnel as the steps above it empty', () => {
    const quiet = { ...counts, permits: { ...counts.permits!, waiting: 0, oldestWaitingYmd: null, investigating: 1 } }
    expect(plainSentence(funnel(buildOverview(quiet, ALL, NOW), 'jobs').next!.words)).toBe('Next: decide. 1 permit waits under Investigating.')
    const none = { ...quiet, permits: { ...quiet.permits!, investigating: 0 } }
    expect(plainSentence(funnel(buildOverview(none, ALL, NOW), 'jobs').next!.words)).toBe('Next: call. 150 wait on the deck.')
    const talking = { ...counts, hiring: { ...counts.hiring!, interview: 2, tryout: 1 } }
    expect(plainSentence(funnel(buildOverview(talking, ALL, NOW), 'hires').next!.words)).toBe('Next: talk to them. 3 are in Interview or on a Try-out.')
    const ranked = { ...counts, subs: { ...counts.subs!, ranked: 4 } }
    expect(plainSentence(funnel(buildOverview(ranked, ALL, NOW), 'subs').next!.words)).toBe('Next: call. 81 companies have never been called.')
  })

  it('says when a funnel was last worked, and flags it after thirty days', () => {
    const page = buildOverview(counts, ALL, NOW)
    expect(funnel(page, 'jobs').alive).toEqual({ words: 'Last call', day: 'Oct 12', stale: true })
    expect(funnel(page, 'subs').alive).toEqual({ words: 'Last call', day: 'Nov 10', stale: false })
    expect(funnel(page, 'hires').alive).toEqual({ words: 'Last candidate added', day: 'Sep 15', stale: true })
  })

  it('an estimator with Permits alone gets Jobs, its first two steps open and the rest as words', () => {
    const doors: OverviewDoors = { deck: false, permits: true, hiring: false, hiringWhole: false, roll: false, report: false }
    const page = buildOverview({ ...NONE, permits: counts.permits }, doors, NOW)
    expect(page.buckets.map((b) => b.heading)).toEqual(['Jobs'])
    const jobs = funnel(page, 'jobs')
    expect(jobs.steps.map((s) => s.open)).toEqual([true, true, false, false])
    expect(jobs.steps[2]!.closedWords).toBe('The office calls the builders you pursue.')
    expect(jobs.alive).toBeNull()
    expect(page.week).toBeNull()
    expect(page.report).toBeNull()
    expect(page.hint).toBe('You see the doors you hold. A dev can open more of Prospects on your desk in People.')
  })

  it('a shared Hiring column opens Screen and the talking step, never the State roll or Hire', () => {
    const doors: OverviewDoors = { deck: true, permits: true, hiring: true, hiringWhole: false, roll: false, report: false }
    const hires = funnel(buildOverview({ ...counts, roll: null }, doors, NOW), 'hires')
    expect(hires.steps.map((s) => s.open)).toEqual([false, true, true, false])
  })

  it('a step with nothing in it says what fills it, and its press opens the step that feeds it', () => {
    const page = buildOverview(counts, ALL, NOW)
    const talk = funnel(page, 'hires').steps[2]!
    expect(talk.empty).toEqual({ main: 'No candidates in Interview yet.', next: 'Screen', tail: 'is where one is advanced.' })
    expect(talk.press).toEqual({ label: 'Open Screen', to: '/prospects?tab=team&stage=screen' })
    expect(funnel(page, 'subs').steps[1]!.empty?.main).toBe('No companies ranked yet.')
    expect(funnel(page, 'hires').steps[0]!.then).toBe('Then: Add to Screen puts one on the Hiring board.')
    expect(funnel(page, 'hires').steps[0]!.thenGap).toBe(false)
  })

  it('says on Contact how many wait on us in Messages, and nothing when the threads were not read', () => {
    const page = buildOverview(counts, ALL, NOW)
    expect(funnel(page, 'jobs').steps[2]!.facts).toEqual([
      { value: '60', words: 'answered before' },
      { value: '2', words: 'wait on us in Messages' },
    ])
    expect(funnel(page, 'subs').steps[2]!.facts).toEqual([{ value: '0', words: 'answered' }])
    const one = buildOverview({ ...counts, deck: { ...counts.deck!, onMessages: 1 } }, ALL, NOW)
    expect(funnel(one, 'jobs').steps[2]!.facts[1]).toEqual({ value: '1', words: 'waits on us in Messages' })
  })

  it('offers Trade partners only when the bench could be read', () => {
    const closed = buildOverview({ ...counts, subs: { ...counts.subs!, bench: null } }, ALL, NOW)
    expect(funnel(closed, 'subs').steps[3]!.press).toBeNull()
    expect(funnel(buildOverview(counts, ALL, NOW), 'subs').steps[3]!.press).toEqual({ label: 'Open Trade partners', to: '/gc?view=partners' })
  })

  it('writes every sentence in plain words', () => {
    const pages = [buildOverview(counts, ALL, NOW), buildOverview(NONE, { ...ALL, hiringWhole: false, roll: false, deck: false }, NOW)]
    const said = [OVERVIEW_INTRO, ...weekParts(counts.week!)]
    for (const page of pages) {
      if (page.hint) said.push(page.hint)
      for (const f of page.buckets.flatMap((b) => b.funnels)) {
        said.push(f.sub)
        if (f.next) said.push(f.next.words)
        for (const s of f.steps) {
          said.push(s.line, s.closedWords)
          if (s.then) said.push(s.then)
          if (s.empty) said.push(`${s.empty.main} ${s.empty.next} ${s.empty.tail}`)
        }
      }
    }
    for (const words of said.filter(Boolean)) expect(plainWordsFailures(plainSentence(words)), words).toEqual([])
  })
})

describe('weekParts', () => {
  it('reads one call as a call', () => {
    expect(weekParts({ calls: 1, answered: 1, landed: 0 }).map(plainSentence)).toEqual(['1 call', '1 answered', '0 landed'])
  })
})
