import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import type { BuilderShare } from './builderShare'
import {
  filerWords,
  filers,
  filedOnWords,
  filedUnder,
  filedCountsWords,
  filedUnderWords,
  filesAs,
  filesAsWords,
  jobStanding,
  markLine,
  openElsewhere,
  openJobs,
  openJobsWords,
  ordinal,
  ourBidsLine,
  plumbersUsed,
  plumbersUsedWords,
  profileTiles,
  type ProfilePermit,
} from './builderProfile'

const TODAY = '2026-12-02'

let n = 0
const permit = (over: Partial<ProfilePermit> = {}): ProfilePermit => ({
  id: `p${++n}`,
  city: 'Elm City',
  stage: 'applied',
  project_name: null,
  work_type: 'New commercial',
  area_sf: null,
  address: '900 Tanner Row',
  filed_on: '2026-11-26',
  declared_value: 2_400_000,
  contact: 'Sable Creek Construction',
  plumber: null,
  plumber_permit_on: null,
  verdict: null,
  verdict_reason_code: null,
  ...over,
})

const share = (over: Partial<BuilderShare> = {}): BuilderShare => ({ dollars: 7_400_000, dollarsShare: 0.074, permitsShare: 0.056, dollarsRank: 3, permitsRank: 4, ours: false, ...over })

describe('a job’s standing with us', () => {
  it('says each place in the app’s own words', () => {
    expect(jobStanding(permit()).words).toBe('Skim')
    expect(jobStanding(permit({ verdict: 'look' })).words).toBe('Investigating')
    expect(jobStanding(permit({ verdict: 'approach' })).words).toBe('Pursuing')
    expect(jobStanding(permit({ verdict: 'not_for_us', verdict_reason_code: 'too_far' })).words).toBe('Passed: too far')
    expect(jobStanding(permit({ verdict: 'not_for_us', verdict_reason_code: 'sl_too_small' })).words).toBe('Passed: too small, on a second look')
    expect(jobStanding(permit({ verdict: 'not_for_us', verdict_reason_code: null })).words).toBe('Passed: no reason given')
    expect(jobStanding(permit({ verdict: 'not_for_us', verdict_reason_code: 'np_no_answer' })).words).toBe('Not pursuing: could not reach anyone')
    // The office said a plumber has it, and no plumbing permit is on the feed yet.
    expect(jobStanding(permit({ verdict: 'taken' }))).toEqual({ place: 'closed', why: 'plumber', words: 'Has a plumber' })
  })
})

describe('working on now', () => {
  it('lists the permits with no plumbing permit, the newest first, whatever we answered', () => {
    const rows = [
      permit({ id: 'old', filed_on: '2026-10-01', verdict: 'not_for_us', verdict_reason_code: 'too_far', stage: 'issued', declared_value: null, address: '  ' }),
      permit({ id: 'new', filed_on: '2026-11-30', city: 'Fern City' }),
      permit({ id: 'named', plumber: 'Lone Oak Plumbing', plumber_permit_on: '2026-11-01' }),
      permit({ id: 'unnamed', plumber_permit_on: '2026-11-02' }),
    ]
    const jobs = openJobs(rows, TODAY)
    expect(jobs.map((j) => j.id)).toEqual(['new', 'old'])
    expect(jobs[0]).toEqual({ id: 'new', title: 'New commercial', money: '$2.4M', address: '900 Tanner Row', city: 'Fern City', filed: 'applied 2 days ago', standing: { place: 'skim', why: null, words: 'Skim' } })
    expect(jobs[1]).toMatchObject({ money: null, address: 'No address on the permit', filed: 'issued 62 days ago', standing: { words: 'Passed: too far' } })
    expect(plainSentence(openJobsWords(jobs, rows.length))).toBe('2 open jobs in 2 cities. 2 more have a plumbing permit.')
  })

  it('counts in words that fit one job, none, and no permit at all', () => {
    const one = openJobs([permit()], TODAY)
    expect(plainSentence(openJobsWords(one, 1))).toBe('1 open job. No plumbing permit is on any of them.')
    expect(plainSentence(openJobsWords(one, 2))).toBe('1 open job. 1 more has a plumbing permit.')
    expect(plainSentence(openJobsWords([], 3))).toBe('Nothing open now. A plumbing permit is on each of their 3 permits.')
    expect(plainSentence(openJobsWords([], 0))).toBe('No permit in the last twelve months.')
  })
})

describe('the names it files under, and who files', () => {
  const row = { key: 'sablecreekconstruction', name: null, sample_contact: 'Dana Whitlock, Sable Creek Construction' }
  const rows = [
    permit({ contact: 'Dana Whitlock, Sable Creek Construction' }),
    permit({ contact: 'Dana Whitlock, Sable Creek Construction' }),
    permit({ contact: 'dana whitlock, Sable Creek Const. LLC' }),
    permit({ contact: 'Sable Creek Const. LLC' }),
    permit({ contact: 'SCC Builders' }),
    permit({ contact: null }),
  ]

  it('names every other spelling, the most used first, and never its own', () => {
    expect(filesAs(row, rows)).toEqual(['Sable Creek Const. LLC', 'SCC Builders'])
    expect(filesAsWords(filesAs(row, rows))).toBe('also files as Sable Creek Const. LLC · SCC Builders')
    expect(filesAsWords([])).toBeNull()
    expect(filesAsWords(['A', 'B', 'C', 'D', 'E'])).toBe('also files as A · B · C and 2 more')
    // A name the office gave is the page's own, and each of the feed's spellings is then another one. Level counts go by the alphabet.
    expect(filesAs({ ...row, name: 'Sable Creek' }, rows)).toEqual(['Sable Creek Const. LLC', 'Sable Creek Construction', 'SCC Builders'])
  })

  it('lists every spelling the page folded with its count, and marks the page’s own (step 6)', () => {
    expect(filedUnder(row, rows)).toEqual([
      { name: 'Sable Creek Const. LLC', permits: 2, own: false },
      { name: 'Sable Creek Construction', permits: 2, own: true },
      { name: 'SCC Builders', permits: 1, own: false },
    ])
    // A permit whose line names nobody is under no spelling: five of the six are counted.
    expect(filedUnder(row, rows).reduce((n, f) => n + f.permits, 0)).toBe(5)
    // A name the office gave matches no spelling, so none is marked.
    expect(filedUnder({ ...row, name: 'Sable Creek' }, rows).some((f) => f.own)).toBe(false)
  })

  it('says how many spellings are folded, and nothing under two', () => {
    expect(plainSentence(filedUnderWords(filedUnder(row, rows)) ?? '')).toBe('3 spellings on their permits are folded into this page.')
    expect(filedUnderWords(filedUnder(row, [rows[0]!, rows[1]!]))).toBeNull()
    expect(filedUnderWords([])).toBeNull()
    // What the counts are counts of, and the list's own count when it is more (finding 1032).
    expect(plainSentence(filedCountsWords(filedUnder(row, rows), 23) ?? '')).toBe('Each count is of the permits this page reads, 5 in all. Builders counts 23 for them, and the others are not read here.')
    expect(plainSentence(filedCountsWords(filedUnder(row, rows), 5) ?? '')).toBe('Each count is of the permits this page reads, 5 in all.')
    expect(plainSentence(filedCountsWords(filedUnder(row, rows), 0) ?? '')).toBe('Each count is of the permits this page reads, 5 in all.')
    expect(filedCountsWords(filedUnder(row, [rows[0]!, rows[1]!]), 23)).toBeNull()
    expect(plainSentence(filedOnWords(1))).toBe('on 1 permit')
    expect(plainSentence(filedOnWords(4))).toBe('on 4 permits')
  })

  it('counts the people named beside the company, one spelling a person', () => {
    expect(filers(rows)).toEqual([{ name: 'Dana Whitlock', permits: 3 }])
    expect(plainSentence(filerWords({ name: 'Dana Whitlock', permits: 3 }, 6))).toBe('Dana Whitlock, on 3 of the 6.')
    // A line that is a person alone is the builder, not someone who files for it.
    expect(filers([permit({ contact: 'Richard Kenly' })])).toEqual([])
  })
})

describe('who they use', () => {
  it('counts plumbers on the jobs that name one, and judges the tie from three', () => {
    const rows = [
      ...Array.from({ length: 5 }, () => permit({ plumber: 'Lone Oak Plumbing', plumber_permit_on: '2026-11-01' })),
      permit({ plumber: 'Tri-County Mechanical', plumber_permit_on: '2026-11-01' }),
      permit({ plumber: 'Tri-County Mechanical, LLC', plumber_permit_on: '2026-11-01' }),
      permit({ plumber_permit_on: '2026-11-01' }),
      permit(),
    ]
    const used = plumbersUsed(rows)
    expect(used).toMatchObject({ named: 7, unnamed: 1, tie: 'leans' })
    expect(used.list.map((p) => [p.name, p.jobs])).toEqual([['Lone Oak Plumbing', 5], ['Tri-County Mechanical', 2]])
    expect(plainSentence(plumbersUsedWords(used))).toBe('Lone Oak Plumbing on 5 of the 7 jobs that name a plumber. Tri-County Mechanical on 2.')
  })

  it('counts the rest past three names, and judges nobody on two jobs', () => {
    const rows = ['A Plumbing', 'A Plumbing', 'B Plumbing', 'C Plumbing', 'D Plumbing', 'E Plumbing'].map((plumber) => permit({ plumber, plumber_permit_on: '2026-11-01' }))
    const used = plumbersUsed(rows)
    expect(used.tie).toBe('shops')
    expect(plainSentence(plumbersUsedWords(used))).toBe('A Plumbing on 2 of the 6 jobs that name a plumber. B Plumbing on 1. C Plumbing on 1. 2 more on 2.')
    expect(plumbersUsed(rows.slice(0, 2)).tie).toBeNull()
    expect(plainSentence(plumbersUsedWords(plumbersUsed(rows.slice(0, 1))))).toBe('A Plumbing on the one job that names a plumber.')
  })

  it('says so where the permits name no plumber', () => {
    expect(plainSentence(plumbersUsedWords(plumbersUsed([permit({ plumber_permit_on: '2026-11-01' }), permit()])))).toBe('A plumbing permit is on 1 of their jobs, and none names the plumber.')
    expect(plumbersUsedWords(plumbersUsed([permit()]))).toBe('No plumbing permit on any of their jobs yet.')
  })
})

describe('who they use, beside a list that counts permits the page does not hold (finding 895)', () => {
  // Builders counts every permit of the name, history too. The page's own read leaves history out.
  const listRow = (over: Partial<{ permits: number; open: number; plumber: string | null; plumber_jobs: number }> = {}) => ({ permits: 7, open: 4, plumber: null, plumber_jobs: 0, ...over })
  const open4 = [permit(), permit(), permit(), permit()]

  it('says the plumbing permits the list counts, where the page holds none of them', () => {
    // The walker's company: 7 permits, 4 open now, and the three with a plumbing permit are not on the page's read.
    const used = plumbersUsed(open4, listRow())
    expect(used).toMatchObject({ named: 0, unnamed: 0, elsewhere: 3, listed: null })
    expect(plainSentence(plumbersUsedWords(used))).toBe('A plumbing permit is on 3 of their jobs, and none names the plumber.')
    // The line over the jobs counts them too.
    expect(plainSentence(openJobsWords(openJobs(open4, TODAY), open4.length + used.elsewhere))).toBe('4 open jobs. 3 more have a plumbing permit.')
  })

  it('adds the ones it does not hold to the ones it does', () => {
    const used = plumbersUsed([...open4, permit({ plumber_permit_on: '2026-11-01' })], listRow({ permits: 8 }))
    expect(used).toMatchObject({ unnamed: 1, elsewhere: 3 })
    expect(plainSentence(plumbersUsedWords(used))).toBe('A plumbing permit is on 4 of their jobs, and none names the plumber.')
  })

  it('names the plumber the list names, where the page’s own permits name nobody', () => {
    const used = plumbersUsed(open4, listRow({ plumber: 'Lone Oak Plumbing', plumber_jobs: 2 }))
    expect(used.listed).toMatchObject({ name: 'Lone Oak Plumbing', jobs: 2 })
    expect(plainSentence(plumbersUsedWords(used))).toBe('Lone Oak Plumbing on 2 of the 3 jobs with a plumbing permit.')
    expect(plainSentence(plumbersUsedWords(plumbersUsed([permit()], { permits: 2, open: 1, plumber: 'Lone Oak Plumbing', plumber_jobs: 1 })))).toBe('Lone Oak Plumbing on the one job with a plumbing permit.')
    // The tile says the list's count, never 0 plumbers named.
    expect(profileTiles({ bids: 0 }, share(), 4, used)[2]).toEqual({ key: 'plumbers', big: '2', words: 'jobs name Lone Oak Plumbing', more: null })
  })

  it('keeps its own count where its permits name a plumber, and says how many more jobs have a plumbing permit', () => {
    const rows = [...open4, permit({ plumber: 'Lone Oak Plumbing', plumber_permit_on: '2026-11-01' }), permit({ plumber: 'Lone Oak Plumbing', plumber_permit_on: '2026-11-02' })]
    const used = plumbersUsed(rows, listRow({ permits: 9, open: 4, plumber: 'Lone Oak Plumbing', plumber_jobs: 4 }))
    expect(used).toMatchObject({ named: 2, elsewhere: 3, listed: null })
    expect(plainSentence(plumbersUsedWords(used))).toBe('Lone Oak Plumbing on 2 of the 2 jobs that name a plumber. A plumbing permit is on 3 more of their jobs.')
  })

  it('says the open permits the list counts and the page does not list, so the page adds up to the row', () => {
    // 6 permits and 3 open on Builders, and the page's read holds none of them.
    const row = listRow({ permits: 6, open: 3 })
    const used = plumbersUsed([], row)
    expect(used.elsewhere).toBe(3)
    expect(openElsewhere(row, 0)).toBe(3)
    expect(plainSentence(openJobsWords([], used.elsewhere, 3))).toBe('No job is listed here. Builders counts 3 permits with no plumbing permit and 3 with one.')
    expect(plainSentence(openJobsWords([], 0, 1))).toBe('No job is listed here. Builders counts 1 permit with no plumbing permit.')
    // 7 permits and 5 open on Builders: the page lists 4 jobs, one open permit is not listed, and 2 have a plumbing permit.
    const some = listRow({ permits: 7, open: 5 })
    const jobs = openJobs(open4, TODAY)
    expect(openElsewhere(some, jobs.length)).toBe(1)
    expect(plainSentence(openJobsWords(jobs, open4.length + plumbersUsed(open4, some).elsewhere, 1))).toBe('4 open jobs. 2 more have a plumbing permit. Builders counts 1 more with no plumbing permit, not listed here.')
    expect(profileTiles({ bids: 0 }, share(), 4, plumbersUsed(open4, some), 1)[0]).toEqual({ key: 'open', big: '4', words: 'jobs open now', more: '1 more on Builders, not listed here' })
    // A page that lists every open permit says nothing more, and a list read a moment before the page never counts under nothing.
    expect(openElsewhere(listRow({ permits: 7, open: 4 }), 4)).toBe(0)
    expect(openElsewhere(listRow({ permits: 7, open: 3 }), 4)).toBe(0)
    expect(profileTiles({ bids: 0 }, share(), 4, plumbersUsed(open4, listRow()))[0]?.more).toBeNull()
  })

  it('changes nothing where the page holds every plumbing permit the list counts, or no row is given', () => {
    const rows = [permit({ plumber_permit_on: '2026-11-01' }), permit()]
    expect(plumbersUsed(rows, listRow({ permits: 2, open: 1 }))).toMatchObject({ unnamed: 1, elsewhere: 0, listed: null })
    expect(plumbersUsed(rows)).toMatchObject({ elsewhere: 0, listed: null })
    // A list read a moment before the page can count fewer: never under nothing.
    expect(plumbersUsed(rows, listRow({ permits: 1, open: 1 })).elsewhere).toBe(0)
    expect(plumbersUsedWords(plumbersUsed([permit()], listRow({ permits: 1, open: 1 })))).toBe('No plumbing permit on any of their jobs yet.')
  })
})

describe('the four tiles', () => {
  it('reads the count, the two shares with a rank on each, the plumbers and our bids', () => {
    const used = plumbersUsed([permit({ plumber: 'Lone Oak Plumbing' }), permit({ plumber: 'Tri-County Mechanical' }), permit({ plumber: 'Lone Oak Plumbing' })])
    expect(profileTiles({ bids: 0 }, share(), 5, used)).toEqual([
      { key: 'open', big: '5', words: 'jobs open now', more: null },
      { key: 'share', big: '7.4%', words: 'of the dollars declared · 3rd', more: '5.6% of the permits · 4th' },
      { key: 'plumbers', big: '2', words: 'plumbers on 3 jobs that name one', more: null },
      { key: 'bids', big: '0', words: 'bids from us in two years', more: null },
    ])
  })

  it('leads with the permits where no value is declared, and fits one of each', () => {
    const tiles = profileTiles({ bids: 1 }, share({ dollars: null, dollarsShare: null, dollarsRank: null, permitsShare: 0.0004, permitsRank: 21 }), 1, plumbersUsed([permit()]))
    expect(tiles.map((t) => `${t.big} ${t.words}`)).toEqual(['1 job open now', 'under 0.1% of the permits · 21st', '0 plumbers named on their permits', '1 bid from us in two years'])
    expect(tiles[1]?.more).toBe('No value declared on their permits.')
  })

  it('writes a rank as a place', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th'])
  })
})

describe('us and them', () => {
  it('says our bids and the mark', () => {
    expect(ourBidsLine({ bids: 0, won: 0, last_bid_on: null }, TODAY)).toBe('No bid in two years.')
    expect(plainSentence(ourBidsLine({ bids: 5, won: 3, last_bid_on: '2026-08-26' }, TODAY))).toBe('5 priced, 3 won in two years, the last on Aug 26.')
    expect(plainSentence(ourBidsLine({ bids: 1, won: 0, last_bid_on: '2025-08-26' }, TODAY))).toBe('1 priced, none won in two years, the last on Aug 26, 2025.')
    expect(markLine({ mark: null, mark_reason: null, mark_by_name: null })).toBe('No mark.')
    expect(plainSentence(markLine({ mark: 'good', mark_reason: 'Pays on time. ', mark_by_name: 'Dana' }))).toBe('Marked Good by Dana: Pays on time.')
    expect(plainSentence(markLine({ mark: 'avoid', mark_reason: '', mark_by_name: null }))).toBe('Marked Avoid.')
  })
})
