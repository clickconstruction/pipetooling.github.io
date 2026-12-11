import { describe, expect, it } from 'vitest'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import type { Movement, MovementReason } from './onSite'
import { LOW_DAYS_MAX, LOW_DAYS_MIN, LOW_UNDER_DAYS, NONE_LEFT, TOO_LITTLE_USE, anyPartCouldBeLow, anyPartPaced, askForWords, atMarkWords, daysLeftWords, lowByMarkCount, lowWhyWords, lowDaysCheck, lowDaysSetting, lowDaysText, onHandWords, paceWindowWhole, partPace, runningLowRows, runningLowRule, runningLowTile, useByRow, usedAWeekWords, type PartUse } from './runningLow'
import type { SitePartRow } from './siteRollup'

const NOW = new Date('2026-12-09T18:00:00Z')
const daysAgo = (n: number): string => new Date(NOW.getTime() - n * 86_400_000).toISOString()

let seq = 0
function move(reason: MovementReason, partName: string, quantity: number, at: string, over: Partial<Movement> = {}): Movement {
  seq += 1
  return { id: `m${seq}`, jobId: 'job-1', partId: null, partName, manufacturer: null, quantity, reason, fromContainerId: 'box-1', toContainerId: null, note: '', byUserId: null, byName: 'Jordan', at, source: null, itemId: null, ...over }
}

function partRow(key: string, name: string, total: number): SitePartRow {
  return { key, name, partId: null, manufacturer: null, spellings: [{ name, pieces: total }], total, boxes: [], cannotFind: 0, short: 0, due: false, countedAt: null, memberKeys: [key] }
}

describe('what the site used of each part in the last two weeks', () => {
  it('adds the Used rows of the window and leaves an older one out', () => {
    const use = useByRow([move('used', '2" 90 PVC', 4, daysAgo(1)), move('used', '2" 90 PVC', 5, daysAgo(13)), move('used', '2" 90 PVC', 30, daysAgo(15))], NOW)
    expect([...use.values()]).toEqual([expect.objectContaining({ used: 9, rows: 2, name: '2" 90 PVC' })])
  })

  it('reads the Used press alone: what was taken, lost, broken or sent back is not the pace of the work', () => {
    const rows = (['taken', 'cannot_find', 'damaged', 'returned', 'moved', 'delivered', 'counted'] as const).map((reason) => move(reason, 'No-hub coupling 4"', 8, daysAgo(2)))
    expect(useByRow(rows, NOW).size).toBe(0)
  })

  it('folds two spellings of one name, as By part does, and names the row as its newest press did', () => {
    const use = useByRow([move('used', '2 inch 90 pvc', 2, daysAgo(5)), move('used', '2" 90 PVC', 3, daysAgo(1))], NOW)
    expect(use.size).toBe(1)
    expect([...use.values()][0]).toMatchObject({ used: 5, rows: 2, name: '2" 90 PVC' })
  })

  it('keys a parts-book part by its id, and joins the names a person joined', () => {
    const book = useByRow([move('used', 'Wax ring', 1, daysAgo(1), { partId: 'p-7' }), move('used', 'Wax ring, standard', 1, daysAgo(2), { partId: 'p-7' })], NOW)
    expect([...book.keys()]).toEqual(['id:p-7'])
    const joined = useByRow([move('used', 'copper tee 3/4', 2, daysAgo(1)), move('used', 'tee, copper, three quarter', 2, daysAgo(2))], NOW, () => 'joined')
    expect(joined.get('joined')).toMatchObject({ used: 4, rows: 2 })
  })

  it('counts a row a fast phone clock stamped after now', () => {
    expect(useByRow([move('used', 'Wax ring', 1, new Date(NOW.getTime() + 60_000).toISOString())], NOW).size).toBe(1)
  })
})

describe('one part’s reading', () => {
  it('reads the mock-up’s first row: 2 on hand at 3 a week is about 4 days, and the ask is 6', () => {
    const pace = partPace({ onHand: 2, used: 6, usedRows: 3 })
    expect(pace).toMatchObject({ daysLeft: 4, low: true, lowBy: 'pace', askFor: 6 })
    expect(plainSentence(daysLeftWords(pace))).toBe('about 4 days left')
    expect(plainSentence(usedAWeekWords(pace))).toBe('3 used a week')
  })

  it('never calls a part low on a single Used row, however many pieces it took', () => {
    const pace = partPace({ onHand: 1, used: 40, usedRows: 1 })
    expect(pace).toMatchObject({ perDay: null, daysLeft: null, low: false, lowBy: null, askFor: null })
    expect(daysLeftWords(pace)).toBe(TOO_LITTLE_USE)
    expect(usedAWeekWords(pace)).toBe('')
  })

  it('is low under a week and not at a week', () => {
    // 14 used in 14 days is one a day.
    expect(partPace({ onHand: 6, used: 14, usedRows: 4 })).toMatchObject({ daysLeft: 6, low: true })
    expect(partPace({ onHand: 7, used: 14, usedRows: 4 })).toMatchObject({ daysLeft: 7, low: false })
    // 6.9 days is under a week: the days round down and the rule does not round at all.
    expect(partPace({ onHand: 69, used: 140, usedRows: 9 })).toMatchObject({ daysLeft: 6, low: true })
  })

  it('takes the Settings number in place of a week', () => {
    expect(partPace({ onHand: 9, used: 14, usedRows: 4, lowUnderDays: 10 }).low).toBe(true)
    expect(partPace({ onHand: 9, used: 14, usedRows: 4, lowUnderDays: 3 }).low).toBe(false)
  })

  it('reads none left for a part used down to none, and under a day for the last pieces', () => {
    const none = partPace({ onHand: 0, used: 8, usedRows: 2 })
    expect(none).toMatchObject({ daysLeft: 0, low: true, askFor: 8 })
    expect(daysLeftWords(none)).toBe(NONE_LEFT)
    expect(plainSentence(daysLeftWords(partPace({ onHand: 1, used: 28, usedRows: 5 })))).toBe('under a day left')
    expect(plainSentence(daysLeftWords(partPace({ onHand: 2, used: 28, usedRows: 5 })))).toBe('about 1 day left')
  })

  it('reads a ledger that ran under none as none on hand', () => {
    expect(partPace({ onHand: -3, used: 8, usedRows: 2 })).toMatchObject({ onHand: 0, daysLeft: 0, low: true })
  })

  it('asks for two weeks at the pace, rounded up, and never less what is on hand', () => {
    expect(partPace({ onHand: 6, used: 18, usedRows: 6 }).askFor).toBe(18)
    expect(partPace({ onHand: 500, used: 18, usedRows: 6 }).askFor).toBe(18)
    expect(partPace({ onHand: 0, used: 0.5, usedRows: 2 }).askFor).toBe(1)
  })

  it('is low at the office’s own mark whatever the pace says, and the count is then the person’s', () => {
    expect(partPace({ onHand: 20, used: 0, usedRows: 0, mark: 20 })).toMatchObject({ low: true, lowBy: 'mark', askFor: null })
    expect(partPace({ onHand: 21, used: 0, usedRows: 0, mark: 20 }).low).toBe(false)
    // The pace says it first when both do.
    expect(partPace({ onHand: 2, used: 6, usedRows: 3, mark: 20 }).lowBy).toBe('pace')
  })

  it('keeps the office’s mark on the reading, and says it where the days sit when the mark alone lists the part', () => {
    expect(partPace({ onHand: 2, used: 6, usedRows: 3 }).mark).toBeNull()
    expect(partPace({ onHand: 2, used: 6, usedRows: 3, mark: null }).mark).toBeNull()
    expect(partPace({ onHand: 50, used: 0, usedRows: 0, mark: 20 })).toMatchObject({ low: false, lowBy: null, mark: 20 })
    // No pace: the row read *too little use to say* before, which is no reason to be on the list.
    const still = partPace({ onHand: 8, used: 0, usedRows: 0, mark: 10 })
    expect(plainSentence(lowWhyWords(still))).toBe('at the office’s mark of 10')
    expect(sentenceParts(lowWhyWords(still))).toEqual(['at the office’s mark of ', { kind: 'mark', text: '10' }])
    // A slow pace: 8 on hand at 3 a week is about 18 days, which would read as no hurry.
    const slow = partPace({ onHand: 8, used: 6, usedRows: 2, mark: 10 })
    expect(slow).toMatchObject({ low: true, lowBy: 'mark', daysLeft: 18 })
    expect(plainSentence(lowWhyWords(slow))).toBe('at the office’s mark of 10')
    // Low by its pace reads its days, mark or no mark.
    expect(plainSentence(lowWhyWords(partPace({ onHand: 2, used: 6, usedRows: 3, mark: 20 })))).toBe('about 4 days left')
    expect(plainSentence(lowWhyWords(partPace({ onHand: 2, used: 6, usedRows: 3 })))).toBe('about 4 days left')
    // None on hand reads none left either way.
    expect(lowWhyWords(partPace({ onHand: 0, used: 0, usedRows: 0, mark: 10 }))).toBe(NONE_LEFT)
    expect(plainSentence(atMarkWords(1200))).toBe('at the office’s mark of 1,200')
  })

  it('knows when any part could be low: one has a pace, or the office marked one', () => {
    const paced = new Map<string, PartUse>([['words:a', { used: 6, rows: 2, name: 'a', partId: null, manufacturer: null, lastUsedAt: daysAgo(1) }]])
    const once = new Map<string, PartUse>([['words:a', { used: 6, rows: 1, name: 'a', partId: null, manufacturer: null, lastUsedAt: daysAgo(1) }]])
    expect(anyPartCouldBeLow(paced, new Map())).toBe(true)
    expect(anyPartCouldBeLow(once, new Map())).toBe(false)
    expect(anyPartCouldBeLow(once, null)).toBe(false)
    expect(anyPartCouldBeLow(once, new Map([['id:p1', 10]]))).toBe(true)
    expect(anyPartCouldBeLow(new Map(), new Map([['id:p1', 10]]))).toBe(true)
  })

  it('says about when the fortnight’s use is odd', () => {
    expect(plainSentence(usedAWeekWords(partPace({ onHand: 9, used: 7, usedRows: 3 })))).toBe('about 4 used a week')
    expect(plainSentence(usedAWeekWords(partPace({ onHand: 9, used: 18, usedRows: 3 })))).toBe('9 used a week')
    expect(plainSentence(usedAWeekWords(partPace({ onHand: 9, used: 1, usedRows: 2 })))).toBe('about 1 used a week')
  })

  it('marks the days and the pace as values the screen draws apart', () => {
    expect(sentenceParts(daysLeftWords(partPace({ onHand: 2, used: 6, usedRows: 3 })))).toEqual(['about ', { kind: 'days', text: '4 days' }, ' left'])
    expect(sentenceParts(usedAWeekWords(partPace({ onHand: 2, used: 6, usedRows: 3 })))).toEqual([{ kind: 'pace', text: '3' }, ' used a week'])
  })
})

describe('the Settings number', () => {
  it('is a week when none is set, and a whole number of days held in its range', () => {
    expect(lowDaysSetting(null)).toBe(LOW_UNDER_DAYS)
    expect(lowDaysSetting(undefined)).toBe(LOW_UNDER_DAYS)
    expect(lowDaysSetting(Number.NaN)).toBe(LOW_UNDER_DAYS)
    expect(lowDaysSetting(10.4)).toBe(10)
    expect(lowDaysSetting(0)).toBe(LOW_DAYS_MIN)
    expect(lowDaysSetting(900)).toBe(LOW_DAYS_MAX)
  })
})

describe('the parts that need an order', () => {
  const coupling = partRow('words:coupling', 'No-hub coupling 4"', 2)
  const elbow = partRow('words:elbow', '2" 90 PVC', 6)
  const tee = partRow('words:tee', '3/4" copper tee', 41)
  const ring = partRow('words:ring', 'Wax ring', 3)
  const use = new Map<string, PartUse>([
    ['words:coupling', { used: 6, rows: 3, name: 'No-hub coupling 4"', partId: null, manufacturer: null, lastUsedAt: daysAgo(1) }],
    ['words:elbow', { used: 18, rows: 5, name: '2" 90 PVC', partId: null, manufacturer: null, lastUsedAt: daysAgo(1) }],
    ['words:tee', { used: 10, rows: 4, name: '3/4" copper tee', partId: null, manufacturer: null, lastUsedAt: daysAgo(2) }],
    ['words:ring', { used: 30, rows: 1, name: 'Wax ring', partId: null, manufacturer: null, lastUsedAt: daysAgo(3) }],
  ])
  /** The use of the named rows alone: a part with use and no row is one used down to none. */
  const useOf = (...keys: string[]) => new Map<string, PartUse>([...use].filter(([key]) => keys.includes(key)))

  it('lists the low parts soonest first and leaves out the rest', () => {
    const low = runningLowRows({ rows: [tee, elbow, coupling, ring], use })
    // 2 at 3 a week and 6 at 9 a week both read 4 days: the tie goes by name, as By part sorts.
    expect(low.map((r) => r.name)).toEqual(['2" 90 PVC', 'No-hub coupling 4"'])
    expect(low.map((r) => r.askFor)).toEqual([18, 6])
    expect(low[0]?.row).toBe(elbow)
  })

  it('sorts by the days left before they are rounded', () => {
    const a = partRow('words:a', 'Zinc strap', 9)
    const b = partRow('words:b', 'Anchor bolt', 10)
    const rows = runningLowRows({
      rows: [b, a],
      use: new Map([
        ['words:a', { used: 28, rows: 4, name: 'Zinc strap', partId: null, manufacturer: null, lastUsedAt: daysAgo(1) }],
        ['words:b', { used: 30, rows: 4, name: 'Anchor bolt', partId: null, manufacturer: null, lastUsedAt: daysAgo(1) }],
      ]),
    })
    // 9 at 2 a day is 4.5 days. 10 at 30 a fortnight is 4.67 days. Both read 4.
    expect(rows.map((r) => [r.name, r.daysLeft])).toEqual([['Zinc strap', 4], ['Anchor bolt', 4]])
  })

  it('lists a part used down to none, which By part no longer holds, first and from its use', () => {
    const gone = new Map<string, PartUse>([...useOf('words:elbow', 'words:coupling'), ['id:p-9', { used: 12, rows: 4, name: 'Closet flange', partId: null, manufacturer: 'Oakline', lastUsedAt: daysAgo(1) }]])
    const low = runningLowRows({ rows: [elbow, coupling], use: gone })
    expect(low[0]).toMatchObject({ key: 'id:p-9', name: 'Closet flange', partId: 'p-9', manufacturer: 'Oakline', onHand: 0, daysLeft: 0, askFor: 12, row: null })
    expect(daysLeftWords(low[0]!)).toBe(NONE_LEFT)
  })

  it('never lists a part with a single Used row, in a row or used down to none', () => {
    const one = new Map([['words:ring', { used: 30, rows: 1, name: 'Wax ring', partId: null, manufacturer: null, lastUsedAt: daysAgo(3) }]])
    expect(runningLowRows({ rows: [ring], use: one })).toEqual([])
    expect(runningLowRows({ rows: [], use: one })).toEqual([])
  })

  it('puts a part low by its mark alone after the paced ones', () => {
    const low = runningLowRows({ rows: [tee, coupling], use: useOf('words:tee', 'words:coupling'), marks: new Map([['words:tee', 50]]) })
    expect(low.map((r) => [r.name, r.lowBy])).toEqual([['No-hub coupling 4"', 'pace'], ['3/4" copper tee', 'mark']])
  })

  it('takes the Settings number for every row', () => {
    // 41 at 5 a week is 57 days.
    expect(runningLowRows({ rows: [tee], use: useOf('words:tee'), lowUnderDays: 60 }).map((r) => r.name)).toEqual(['3/4" copper tee'])
  })

  it('reads the ledger end to end: a delivery after the use takes the part off the list', () => {
    const used = [move('used', '2" 90 PVC', 9, daysAgo(8)), move('used', '2" 90 PVC', 9, daysAgo(2))]
    const u = useByRow(used, NOW)
    const key = [...u.keys()][0]!
    expect(runningLowRows({ rows: [partRow(key, '2" 90 PVC', 6)], use: u })).toHaveLength(1)
    // The same use with a load landed: 46 on hand at 9 a week is five weeks.
    expect(runningLowRows({ rows: [partRow(key, '2" 90 PVC', 46)], use: u })).toEqual([])
  })
})

describe('a ledger read that came back full', () => {
  it('is whole when it was not capped, or its oldest row is older than the window', () => {
    expect(paceWindowWhole([{ at: daysAgo(1) }], false, NOW)).toBe(true)
    expect(paceWindowWhole([{ at: daysAgo(1) }, { at: daysAgo(20) }], true, NOW)).toBe(true)
  })
  it('is a floor when it was capped inside the window', () => {
    expect(paceWindowWhole([{ at: daysAgo(1) }, { at: daysAgo(9) }], true, NOW)).toBe(false)
  })
})

describe('the words on the site’s screen', () => {
  it('the tile counts the low parts and says what low means', () => {
    expect(runningLowTile(2, 7)).toEqual({ big: '2', small: 'under a week left' })
    expect(runningLowTile(0, 10)).toEqual({ big: '0', small: 'under 10 days left' })
    expect(runningLowTile(1, 1)).toEqual({ big: '1', small: 'under a day left' })
  })
  it('the tile’s words stay true when the office’s mark lists a part', () => {
    expect(runningLowTile(3, 7, 0)).toEqual({ big: '3', small: 'under a week left' })
    expect(runningLowTile(3, 7, 1)).toEqual({ big: '3', small: 'under a week left, or at the office’s mark' })
    expect(runningLowTile(2, 7, 2)).toEqual({ big: '2', small: 'at the office’s mark' })
    expect(lowByMarkCount([partPace({ onHand: 8, used: 0, usedRows: 0, mark: 10 }), partPace({ onHand: 2, used: 6, usedRows: 3, mark: 20 }), partPace({ onHand: 2, used: 6, usedRows: 3 })])).toBe(1)
  })
  it('the rule marks the Settings number as its value', () => {
    expect(sentenceParts(runningLowRule(7))).toEqual(['Under ', { kind: 'lowDays', text: '7 days' }, ' left at the pace of the last two weeks.'])
    expect(plainSentence(runningLowRule(1))).toBe('Under 1 day left at the pace of the last two weeks.')
    expect(lowDaysText(30)).toBe('30 days')
  })
  it('a row reads what is on hand and the count that covers two more weeks', () => {
    const pace = partPace({ onHand: 2, used: 6, usedRows: 3 })
    expect(plainSentence(onHandWords(pace))).toBe('2 on hand')
    expect(plainSentence(askForWords(pace))).toBe('6 covers two more weeks')
    expect(askForWords(partPace({ onHand: 2, used: 6, usedRows: 1 }))).toBe('')
  })
  it('the Settings number is a whole number of days from 1 to 60', () => {
    expect(lowDaysCheck('7')).toBeNull()
    expect(lowDaysCheck('60')).toBeNull()
    expect(lowDaysCheck('')).toBe('Type a whole number of days.')
    expect(lowDaysCheck('2.5')).toBe('Type a whole number of days.')
    expect(lowDaysCheck('0')).toBe('Type a number from 1 to 60.')
    expect(lowDaysCheck('61')).toBe('Type a number from 1 to 60.')
  })
})

describe('whether any part has a pace', () => {
  it('is false with no use, or with one Used row a part, and true once a part has two', () => {
    expect(anyPartPaced(new Map())).toBe(false)
    expect(anyPartPaced(useByRow([move('used', 'Wax ring', 9, daysAgo(1)), move('used', 'Closet flange', 2, daysAgo(2))], NOW))).toBe(false)
    expect(anyPartPaced(useByRow([move('used', 'Wax ring', 1, daysAgo(1)), move('used', 'Wax ring', 1, daysAgo(2))], NOW))).toBe(true)
  })
})

