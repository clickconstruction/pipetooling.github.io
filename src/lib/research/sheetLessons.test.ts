import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { TODAYS_SHEET } from './permitBand'
import type { ContactHistory, PermitVerdict, ResearchPermitRow } from './permitResearch'
import { withSheetNumber } from './permitSheet'
import { skimScore, type PassReasonCode, type SkimContext } from './permitSkim'
import { lessonPatterns, lessonsAgreeWords, lessonsCountedWords, lessonsHeading, sheetDisagreements, standingAnswer, type SheetAnswer } from './sheetLessons'

// Every name, street and number here is made up.
function row(id: string, over: Partial<ResearchPermitRow> = {}): ResearchPermitRow {
  return {
    id,
    city: 'San Antonio',
    source: 'sa-applied',
    permit_number: `COM-${id}`,
    permit_type: 'Commercial Project Application',
    stage: 'applied',
    residential: false,
    work_type: 'New commercial',
    project_name: null,
    address: `${id} SAMPLE ST`,
    zip: '78245',
    lat: 29.5,
    lng: -98.6,
    submitted_on: '2026-11-06',
    issued_on: null,
    filed_on: '2026-11-06',
    declared_value: 2_100_000,
    area_sf: 18_400,
    contact: 'Ridgeway Builders',
    plumber: null,
    plumber_permit_on: null,
    verdict: null,
    verdict_reason: null,
    verdict_look_again_on: null,
    verdict_prospect_id: null,
    verdict_by: null,
    verdict_by_name: null,
    verdict_at: null,
    ...over,
  }
}
const won: ContactHistory = { key: 'ridgewaybuilders', bids: 5, won: 3, last_bid_on: '2026-06-01', on_deck: false }
const ctx: SkimContext = { todayYmd: '2026-11-10', office: { lat: 29.42, lng: -98.49 }, history: new Map([[won.key, won]]) }

function answered(id: string, answer: 'keep' | 'pass', reasonCode: PassReasonCode | null, over: Partial<ResearchPermitRow> = {}, in_: SkimContext = ctx): SheetAnswer {
  return { card: skimScore(row(id, over), in_), ctx: in_, answer, reasonCode }
}
// Near the office and wanted on every line: a pass of it is a disagreement.
const wanted = (id: string, reasonCode: PassReasonCode | null, over: Partial<ResearchPermitRow> = {}) => answered(id, 'pass', reasonCode, over)
// About 44 miles out: Acceptable by its miles alone.
const far = { lat: 29.75, lng: -98.9 }

describe('a standing answer (punch list #464, step 5)', () => {
  it('reads investigating and pursuing as a keep, not for us as a pass, and nothing else as an answer', () => {
    const of = (verdict: PermitVerdict | null, code: string | null = null) => standingAnswer({ verdict, verdict_reason_code: code })
    expect(of('look')).toEqual({ answer: 'keep', reasonCode: null })
    expect(of('approach')).toEqual({ answer: 'keep', reasonCode: null })
    expect(of('not_for_us', 'too_far')).toEqual({ answer: 'pass', reasonCode: 'too_far' })
    // A reason that is not one of the skim's four is no reason to learn from.
    expect(of('not_for_us', 'other')).toEqual({ answer: 'pass', reasonCode: null })
    expect(of('not_for_us')).toEqual({ answer: 'pass', reasonCode: null })
    expect(of('taken')).toBeNull()
    expect(of(null)).toBeNull()
  })
})

describe('where the answers and the sheet disagree', () => {
  it('counts a pass of We want it and a keep of Likely not a fit, and nothing in between', () => {
    const answers = [
      wanted('100', 'too_far'),
      answered('200', 'keep', null), // a keep of We want it agrees
      answered('300', 'pass', 'too_far', far), // a pass of Acceptable is no disagreement
      answered('400', 'keep', null, far), // a keep of Acceptable is none either
      answered('500', 'keep', null, { declared_value: 9_000, area_sf: null }), // under $25k: the last band, kept
      answered('600', 'pass', 'too_small', { declared_value: 9_000, area_sf: null }), // a pass of the last band agrees
    ]
    const found = sheetDisagreements(answers, TODAYS_SHEET)
    expect(found.map((d) => [d.answer.card.row.id, d.side])).toEqual([
      ['100', 'passed_want'],
      ['500', 'kept_not_fit'],
    ])
    expect(found[1]!.band.lowest).toEqual(['size'])
  })

  it('reads an answer against the sheet as it stands, so a kept number settles the disagreements it answers', () => {
    const answers = [answered('500', 'keep', null, { declared_value: 9_000, area_sf: null })]
    expect(sheetDisagreements(answers, TODAYS_SHEET)).toHaveLength(1)
    expect(sheetDisagreements(answers, withSheetNumber(TODAYS_SHEET, 'acceptable_usd', 5_000))).toHaveLength(0)
  })

  it('reads a permit at the age it had on the day of its answer', () => {
    // Filed 2026-11-06 and kept four days later: fresh. Read 60 days later it would be stale, and the last band.
    const then = answered('700', 'keep', null)
    const later = answered('700', 'keep', null, {}, { ...ctx, todayYmd: '2027-01-05' })
    expect(sheetDisagreements([then], TODAYS_SHEET)).toHaveLength(0)
    expect(sheetDisagreements([later], TODAYS_SHEET).map((d) => d.band.lowest)).toEqual([['timing']])
  })
})

describe('the patterns', () => {
  const words = (answers: SheetAnswer[]) => lessonPatterns(sheetDisagreements(answers, TODAYS_SHEET)).map((p) => [p.key, p.count, plainSentence(p.words)])

  it('sorts a pass by the reason pressed and says what its permits had in common', () => {
    expect(
      words([
        wanted('100', 'too_far'),
        wanted('101', 'too_far', { lat: 29.48, lng: -98.58 }),
        wanted('102', 'too_small', { declared_value: 300_000 }),
        wanted('103', 'too_small', { declared_value: 450_000 }),
        wanted('104', 'too_small', { declared_value: 450_000 }),
        wanted('105', 'not_our_work'),
        wanted('106', 'not_this_builder'),
        wanted('107', 'not_this_builder', { contact: 'Ridgeway Builders LLC', builder_name: 'Ridgeway Builders' }),
        wanted('108', null),
      ]),
    ).toEqual([
      ['pass:too_small', 3, '3 times a permit in We want it was passed as too small. Each declared $300k to $450k.'],
      ['pass:too_far', 2, expect.stringMatching(/^2 times a permit in We want it was passed as too far\. Each was \d+ to \d+ miles out\.$/)],
      ['pass:not_this_builder', 2, '2 times a permit in We want it was passed as not this builder. Each was for Ridgeway Builders.'],
      ['pass:not_our_work', 1, '1 time a permit in We want it was passed as not our work. It was a new commercial building.'],
      ['pass:none', 1, '1 time a permit in We want it was passed with no reason given.'],
    ])
  })

  it('sorts a keep by the line that put its permit in the last band', () => {
    const small = { declared_value: 9_000, area_sf: null }
    const out = { lat: 30.4, lng: -99.6 } // far past 50 miles
    expect(
      words([
        answered('200', 'keep', null, small),
        answered('201', 'keep', null, { declared_value: 20_000, area_sf: null }),
        answered('202', 'keep', null, out),
        answered('203', 'keep', null, { work_type: 'Commercial site work' }),
        answered('204', 'keep', null, {}, { ...ctx, todayYmd: '2027-01-05' }),
        answered('205', 'keep', null, {}, { ...ctx, filesForOthers: new Set(['205']) }),
        answered('206', 'keep', null, { contact: 'Coldwater Construction' }, { ...ctx, marks: new Map([['206', 'avoid']]) }),
      ]),
    ).toEqual([
      ['keep:size', 2, '2 times a permit in Likely not a fit was kept. Each declared $9,000 to $20k.'],
      ['keep:distance', 1, expect.stringMatching(/^1 time a permit in Likely not a fit was kept\. It was \d+ miles out\.$/)],
      ['keep:kind', 1, '1 time a permit in Likely not a fit was kept. It was site work alone.'],
      ['keep:timing', 1, '1 time a permit in Likely not a fit was kept. It was filed 60 days before its answer.'],
      ['keep:never', 1, '1 time a permit in Likely not a fit was kept. It was under a name that only files permits for others.'],
      ['keep:builder', 1, '1 time a permit in Likely not a fit was kept. It was for a builder the sheet reads as cold or marked Avoid.'],
    ])
  })

  it('puts the passes first, each side with its most frequent first, and a pass with no reason last among the passes', () => {
    const small = { declared_value: 9_000, area_sf: null }
    expect(words([answered('200', 'keep', null, small), wanted('108', null), wanted('109', null), wanted('100', 'too_far')]).map((p) => p[0])).toEqual(['pass:too_far', 'pass:none', 'keep:size'])
  })

  it("counts a permit two lines put in the last band under the first of them, in the sheet's order", () => {
    const both = answered('300', 'keep', null, { work_type: 'Commercial site work', declared_value: 9_000, area_sf: null })
    expect(words([both]).map((p) => p[0])).toEqual(['keep:kind'])
  })

  it('leaves the facts off where no permit of the pattern holds one', () => {
    expect(words([wanted('100', 'too_far', { lat: null, lng: null })])).toEqual([['pass:too_far', 1, '1 time a permit in We want it was passed as too far.']])
  })
})

describe('the words around the patterns', () => {
  it('says the count in the heading', () => {
    expect(plainSentence(lessonsHeading(9))).toBe('In the last 30 days the answers and the sheet disagreed 9 times')
    expect(plainSentence(lessonsHeading(1))).toBe('In the last 30 days the answers and the sheet disagreed 1 time')
  })

  it('says how many answers agree where none disagrees', () => {
    expect(plainSentence(lessonsAgreeWords(0))).toBe('The answers teach the sheet once permits are answered. None was answered in the last 30 days.')
    expect(plainSentence(lessonsAgreeWords(1))).toBe('The 1 permit answered in the last 30 days agrees with the sheet.')
    expect(plainSentence(lessonsAgreeWords(7))).toBe('All 7 permits answered in the last 30 days agree with the sheet.')
  })

  it('says what was counted', () => {
    expect(plainSentence(lessonsCountedWords(12))).toBe('Counted over the 12 permits answered in that time, in every city. A pass of a permit in We want it is a disagreement. So is a keep of one in Likely not a fit.')
  })
})
