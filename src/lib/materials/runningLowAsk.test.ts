import { describe, expect, it } from 'vitest'
import { partPace, type RunningLowRow } from './runningLow'
import { TELL_THE_OFFICE, askMoreLabel, canFilePartsRequest, lowAskAfterWords, lowAskPart, lowPartName, lowRowPress, tellOfficeLine, tellRefusedWords, toldOfficeToast } from './runningLowAsk'

function low(name: string, onHand: number, used: number, usedRows: number, over: Partial<RunningLowRow> = {}): RunningLowRow {
  return { ...partPace({ onHand, used, usedRows }), key: `name:${name}`, name, partId: null, manufacturer: null, row: null, ...over }
}

describe('which press a low part’s row gets', () => {
  it('lets the office’s roles and a primary file the request, as the table does', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller', 'primary']) expect(canFilePartsRequest(role)).toBe(true)
    for (const role of ['helpers', 'subcontractor', 'estimator', 'superintendent', null, undefined]) expect(canFilePartsRequest(role)).toBe(false)
  })

  it('reads Ask for 6 more with the count that covers two more weeks', () => {
    // 2 on hand, 6 used in two presses: three a week, and six cover two more weeks.
    const row = low('ZZ test elbow', 2, 6, 2)
    expect(lowRowPress(row, 'assistant')).toEqual({ kind: 'ask', label: 'Ask for 6 more' })
    expect(lowRowPress(row, 'primary')).toEqual({ kind: 'ask', label: 'Ask for 6 more' })
  })

  it('reads Tell the office for a helper or a sub, who cannot file', () => {
    const row = low('ZZ test elbow', 2, 6, 2)
    expect(lowRowPress(row, 'helpers')).toEqual({ kind: 'tell', label: TELL_THE_OFFICE })
    expect(lowRowPress(row, 'subcontractor')).toEqual({ kind: 'tell', label: 'Tell the office' })
  })

  it('reads the part’s own Ask for more when no pace gives a count', () => {
    expect(askMoreLabel(null)).toBe('Ask for more')
    expect(askMoreLabel(1)).toBe('Ask for 1 more')
  })
})

describe('the request a row files', () => {
  it('names the part as its box’s line would, book id and maker kept', () => {
    const row = low('ZZ test coupling', 2, 6, 2, { partId: 'p-9', manufacturer: 'ZZ Maker' })
    expect(lowAskPart(row)).toEqual({ partId: 'p-9', partName: 'ZZ test coupling', manufacturer: 'ZZ Maker' })
    expect(lowPartName(row)).toBe('ZZ test coupling · ZZ Maker')
  })

  it('says under the sheet’s button what the job holds and what the ask is', () => {
    expect(lowAskAfterWords(2, 6)).toBe('The job has 2 on hand. The office gets a request for 6 more.')
    expect(lowAskAfterWords(0, 12)).toBe('The job has none left. The office gets a request for 12 more.')
  })
})

describe('the line Tell the office writes on the job’s thread', () => {
  it('says the part, what is on hand, the days left and the count, in plain words', () => {
    expect(tellOfficeLine(low('ZZ test elbow', 2, 6, 2))).toBe('Running low on site: ZZ test elbow. 2 on hand, about 4 days left. 6 covers two more weeks.')
  })

  it('says none left for a part used down to none', () => {
    expect(tellOfficeLine(low('ZZ test elbow', 0, 6, 2, { manufacturer: 'ZZ Maker' }))).toBe('Running low on site: ZZ test elbow · ZZ Maker. None left. 6 covers two more weeks.')
  })

  it('says the office’s mark where the days sit for a part listed by its mark alone, and leaves the count out with no pace', () => {
    const row: RunningLowRow = { ...partPace({ onHand: 3, used: 0, usedRows: 0, mark: 5 }), key: 'name:x', name: 'ZZ test tee', partId: null, manufacturer: null, row: null }
    expect(row.low).toBe(true)
    expect(tellOfficeLine(row)).toBe('Running low on site: ZZ test tee. 3 on hand, at the office’s mark of 5.')
    // A marked part with a slow pace: 8 on hand at 3 a week is about 18 days, so the mark is why it is listed.
    const slow: RunningLowRow = { ...partPace({ onHand: 8, used: 6, usedRows: 2, mark: 10 }), key: 'name:y', name: 'ZZ test tee', partId: null, manufacturer: null, row: null }
    expect(slow.lowBy).toBe('mark')
    expect(tellOfficeLine(slow)).toBe('Running low on site: ZZ test tee. 8 on hand, at the office’s mark of 10. 6 covers two more weeks.')
    // None on hand reads none left, mark or no mark.
    const none: RunningLowRow = { ...partPace({ onHand: 0, used: 0, usedRows: 0, mark: 5 }), key: 'name:z', name: 'ZZ test tee', partId: null, manufacturer: null, row: null }
    expect(tellOfficeLine(none)).toBe('Running low on site: ZZ test tee. None left.')
    // A row from before the mark was read, with no lowBy, reads as it did.
    expect(tellOfficeLine({ name: 'ZZ test tee', manufacturer: null, onHand: 3, daysLeft: null, askFor: null })).toBe('Running low on site: ZZ test tee. 3 on hand.')
  })

  it('says after the press where the line is, and what to say when the thread refused it', () => {
    const row = low('ZZ test elbow', 2, 6, 2)
    expect(toldOfficeToast(row)).toBe('The office was told that ZZ test elbow is running low. The line is on the job’s thread.')
    expect(tellRefusedWords(row)).toBe('The line did not reach the job’s thread. Tell the office yourself: 6 more ZZ test elbow.')
    expect(tellRefusedWords({ name: 'ZZ test tee', askFor: null })).toBe('The line did not reach the job’s thread. Tell the office yourself: ZZ test tee is running low.')
  })
})
