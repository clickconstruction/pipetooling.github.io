import { describe, expect, it } from 'vitest'
import {
  checkVerdict,
  factLines,
  lineReportWords,
  lineSlowestWords,
  lineSpeed,
  lineTimeWords,
  progressWords,
  reportText,
  secondsWords,
  speedOf,
  summarizeTries,
  type CheckFacts,
  type CheckLine,
} from './connectionCheck'

const line = (key: CheckLine['key'], ...tries: Array<number | null>): CheckLine => ({ key, tries })
const fast = (key: CheckLine['key']) => line(key, 200, 300, 250)

describe('connectionCheck: a try in words', () => {
  it('names fast, slow, very slow and no answer at the lines the sheet set', () => {
    expect(speedOf(999)).toBe('fast')
    expect(speedOf(1000)).toBe('slow')
    expect(speedOf(3000)).toBe('slow')
    expect(speedOf(3001)).toBe('very_slow')
    expect(speedOf(null)).toBe('none')
  })

  it('reads a time in tenths of a second, never 0.0 s', () => {
    expect(secondsWords(312)).toBe('0.3 s')
    expect(secondsWords(4210)).toBe('4.2 s')
    expect(secondsWords(12)).toBe('0.1 s')
  })
})

describe('connectionCheck: three tries', () => {
  it('takes the middle try and the slowest', () => {
    expect(summarizeTries([900, 200, 400])).toEqual({ middle: 400, slowest: 900 })
  })

  it('counts a try that did not answer as the slowest', () => {
    expect(summarizeTries([300, null, 200])).toEqual({ middle: 300, slowest: null })
    expect(summarizeTries([null, null, 200])).toEqual({ middle: null, slowest: null })
    expect(summarizeTries([])).toEqual({ middle: null, slowest: null })
  })

  it('writes the line the report carries', () => {
    expect(lineReportWords(line('site', 300, 500, 250))).toBe('The site: 0.3 s · fast · slowest try 0.5 s')
    expect(lineReportWords(line('bidBoard', 4200, 3900, 5100))).toBe("The Bid Board's read: 4.2 s · very slow · slowest try 5.1 s")
    expect(lineReportWords(line('api', null, null, null))).toBe('The API: did not answer')
    expect(lineSlowestWords(line('api', 200, null, 300))).toBe('one try did not answer')
    expect(lineTimeWords(line('api', 200, null, 300))).toBe('0.3 s')
    expect(lineSpeed(line('smallRead', 1500, 1200, 2000))).toBe('slow')
  })
})

describe('connectionCheck: the verdict', () => {
  it('says so when everything answered fast', () => {
    expect(checkVerdict([fast('site'), fast('api'), fast('smallRead'), fast('bidBoard')])).toEqual({ kind: 'all_fast', words: 'Everything answered fast from here.' })
  })

  it('names the connection when the site itself is slow, whatever the reads did', () => {
    const v = checkVerdict([line('site', 4200, 4100, 4300), fast('api'), line('smallRead', 5000, 5000, 5000), fast('bidBoard')])
    expect(v).toEqual({ kind: 'connection', words: 'Your connection is slow. The site itself took 4.2 s to answer.' })
  })

  it('names the connection when the server did not answer', () => {
    expect(checkVerdict([fast('site'), line('api', null, null, null)]).words).toBe('Your connection is slow. The server the app talks to did not answer.')
  })

  it("names the app's own reads when the road is fast and a read is slow", () => {
    const v = checkVerdict([fast('site'), fast('api'), fast('smallRead'), line('bidBoard', 2400, 2600, 2500)])
    expect(v).toEqual({ kind: 'app_reads', words: "Your connection is fine. The app's own reads are slow. Send this report to the office." })
  })

  it('reads a role with no Bid Board line from the three lines it has', () => {
    expect(checkVerdict([fast('site'), fast('api'), fast('smallRead')]).kind).toBe('all_fast')
  })
})

describe('connectionCheck: the report', () => {
  const facts: CheckFacts = { browser: 'Mozilla/5.0 (Sample)', build: 'v2.9273', connection: '4g', when: 'Thu, Dec 3, 9:14 AM CST', role: 'estimator' }

  it('is plain lines with the verdict on top and no person in it', () => {
    expect(reportText([fast('site'), fast('api'), fast('smallRead'), line('bidBoard', 2400, 2600, 2500)], facts)).toBe(
      [
        'PipeTooling connection check',
        "Your connection is fine. The app's own reads are slow. Send this report to the office.",
        '',
        'The site: 0.3 s · fast · slowest try 0.3 s',
        'The API: 0.3 s · fast · slowest try 0.3 s',
        'A small read: 0.3 s · fast · slowest try 0.3 s',
        "The Bid Board's read: 2.5 s · slow · slowest try 2.6 s",
        'Each line is the middle of 3 tries.',
        '',
        'Build: v2.9273',
        'Role: estimator',
        'Connection: 4g',
        'Checked: Thu, Dec 3, 9:14 AM CST',
        'Browser: Mozilla/5.0 (Sample)',
      ].join('\n'),
    )
  })

  it('says what it does not know instead of leaving a blank', () => {
    const lines = factLines({ browser: '', build: null, connection: null, when: 'now', role: null })
    expect(lines.map((l) => l.value)).toEqual(['not known', 'not known', 'the browser does not say', 'now', 'not known'])
  })

  it('counts the lines while it runs', () => {
    expect(progressWords('api', ['site', 'api', 'smallRead'])).toBe('Checking the API, 2 of 3…')
    expect(progressWords('bidBoard', ['site', 'api', 'smallRead', 'bidBoard'])).toBe("Checking the Bid Board's read, 4 of 4…")
  })
})
