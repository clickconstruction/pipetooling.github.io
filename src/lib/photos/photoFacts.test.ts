import { describe, expect, it } from 'vitest'
import { plainSentence, sentenceParts } from '../valuesInPlace'
import { appTzWallTimeMs } from '../../utils/dateUtils'
import {
  PHOTO_FACTS_WORDS,
  photoFacts,
  photoFactsSmallLines,
  photoFactsStamp,
  photoHasNoTimeOfItsOwn,
  photoKeepsProof,
  photoMilesWords,
  photoPlaceOf,
  photoPlaceWords,
  photoProofOfRow,
  photoTimeFromColumns,
  photoTimeFromOf,
  photoTimeFromOfFile,
  photoWhenWords,
} from './photoFacts'

/** Every place and name here is made up. */
const JOB = { lat: 39.0, lng: -95.0 }
/** About 55 metres north of the job's point: on the lot at a quarter mile. */
const ON_LOT = { lat: 39.0005, lng: -95.0, accuracyM: 6 }
/** About 1.2 miles north of the job's point. */
const AWAY = { lat: 39.01737, lng: -95.0, accuracyM: 6 }

const TAKEN = new Date(appTzWallTimeMs('2026-12-08', 14, 41)).toISOString()
const REACHED = new Date(appTzWallTimeMs('2026-12-09', 8, 2)).toISOString()
const NOW = appTzWallTimeMs('2026-12-10', 9, 0)

describe('photoTimeFromOf', () => {
  it('reads the two words the send writes and nothing else', () => {
    expect(photoTimeFromOf('file')).toBe('file')
    expect(photoTimeFromOf('upload')).toBe('upload')
    for (const v of [null, undefined, '', 'camera', 'FILE', 1, true]) expect(photoTimeFromOf(v)).toBeNull()
  })

  it('writes file for a picture with a time of its own and upload for one with none', () => {
    expect(photoTimeFromOfFile(true)).toBe('file')
    expect(photoTimeFromOfFile(false)).toBe('upload')
  })

  it('names the row’s column only for a send that learned which it was', () => {
    expect(photoTimeFromColumns('file')).toEqual({ taken_at_from: 'file' })
    expect(photoTimeFromColumns('upload')).toEqual({ taken_at_from: 'upload' })
    // A shot an older copy of the app kept on the phone: its row keeps no word, and a resend wipes none.
    for (const v of [null, undefined, '', 'camera']) expect(photoTimeFromColumns(v)).toEqual({})
  })

  it('shows only a picture whose time is when it reached the app under the filter', () => {
    expect(photoHasNoTimeOfItsOwn('upload')).toBe(true)
    expect(photoHasNoTimeOfItsOwn('file')).toBe(false)
    // A row from before the column is not called weak: nobody kept which it was.
    expect(photoHasNoTimeOfItsOwn(null)).toBe(false)
  })
})

describe('photoWhenWords', () => {
  it('says the day and the minute on the company calendar', () => {
    expect(photoWhenWords(TAKEN, NOW)).toBe('Tue Dec 8 at 2:41 pm')
    expect(photoWhenWords(REACHED, NOW)).toBe('Wed Dec 9 at 8:02 am')
  })

  it('says the year of a photo from another year, and of every photo when no now is given', () => {
    expect(photoWhenWords(TAKEN, appTzWallTimeMs('2027-01-04', 9, 0))).toBe('Tue Dec 8, 2026 at 2:41 pm')
    expect(photoWhenWords(TAKEN)).toBe('Tue Dec 8, 2026 at 2:41 pm')
  })

  it('reads the first minute of a day and noon as a person says them', () => {
    expect(photoWhenWords(new Date(appTzWallTimeMs('2026-12-08', 0, 5)).toISOString(), NOW)).toBe('Tue Dec 8 at 12:05 am')
    expect(photoWhenWords(new Date(appTzWallTimeMs('2026-12-08', 12, 0)).toISOString(), NOW)).toBe('Tue Dec 8 at 12:00 pm')
  })

  it('says nothing of a time that does not parse', () => {
    expect(photoWhenWords('', NOW)).toBe('')
    expect(photoWhenWords(null, NOW)).toBe('')
    expect(photoWhenWords('not a time', NOW)).toBe('')
  })
})

describe('photoMilesWords', () => {
  it('reads to the tenth under ten miles and whole from there', () => {
    expect(photoMilesWords(0.02)).toBe('0.1 miles')
    expect(photoMilesWords(0.44)).toBe('0.4 miles')
    expect(photoMilesWords(1.02)).toBe('1 mile')
    expect(photoMilesWords(1.2)).toBe('1.2 miles')
    expect(photoMilesWords(2.04)).toBe('2 miles')
    expect(photoMilesWords(9.94)).toBe('9.9 miles')
    expect(photoMilesWords(9.96)).toBe('10 miles')
    expect(photoMilesWords(1234.4)).toBe('1,234 miles')
  })

  it('says nothing of a distance that is not one', () => {
    expect(photoMilesWords(Number.NaN)).toBe('')
    expect(photoMilesWords(-1)).toBe('')
  })
})

describe('photoPlaceOf', () => {
  it('is on the lot within the reach and away past it', () => {
    expect(photoPlaceOf(ON_LOT, JOB)).toEqual({ kind: 'on_lot' })
    const away = photoPlaceOf(AWAY, JOB)
    expect(away.kind).toBe('away')
    expect(away.kind === 'away' ? Math.round(away.miles * 10) / 10 : null).toBe(1.2)
  })

  it('moves with the Settings number', () => {
    expect(photoPlaceOf(AWAY, JOB, 2).kind).toBe('on_lot')
  })

  it('says no place for a photo that kept none, before it looks at the job', () => {
    expect(photoPlaceOf(null, JOB)).toEqual({ kind: 'no_place' })
    expect(photoPlaceOf(null, null)).toEqual({ kind: 'no_place' })
  })

  it('does not measure against a job with no point, or with a reading wider than the reach', () => {
    expect(photoPlaceOf(ON_LOT, null)).toEqual({ kind: 'not_measured' })
    expect(photoPlaceOf({ ...ON_LOT, accuracyM: 900 }, JOB)).toEqual({ kind: 'not_measured' })
  })

  it('measures a point whose margin the phone did not give', () => {
    expect(photoPlaceOf({ lat: ON_LOT.lat, lng: ON_LOT.lng, accuracyM: null }, JOB)).toEqual({ kind: 'on_lot' })
  })

  it('marks the distance as a value and keeps the lot as words', () => {
    expect(photoPlaceWords({ kind: 'on_lot' })).toBe('on the job’s lot')
    expect(sentenceParts(photoPlaceWords({ kind: 'away', miles: 1.2 }))).toEqual([{ kind: 'miles', text: '1.2 miles' }, ' from the job'])
    expect(photoPlaceWords({ kind: 'not_measured' })).toBe('')
    expect(photoPlaceWords({ kind: 'no_place' })).toBe('')
  })
})

describe('photoFacts', () => {
  it('the strong case, on the lot', () => {
    const f = photoFacts({ takenAt: TAKEN, timeFrom: 'file', point: ON_LOT, jobPoint: JOB, byName: 'Marco Ellison', nowMs: NOW })!
    expect(f.proof).toBe('strong')
    expect(plainSentence(f.sentence)).toBe('Taken Tue Dec 8 at 2:41 pm, on the job’s lot.')
    expect(sentenceParts(f.sentence)).toEqual(['Taken ', { kind: 'when', text: 'Tue Dec 8 at 2:41 pm' }, ', on the job’s lot.'])
    expect(f.source).toBe('The camera’s own time and place')
    expect(f.who).toBe('by Marco Ellison')
  })

  it('the strong case, away from the job', () => {
    const f = photoFacts({ takenAt: TAKEN, timeFrom: 'file', point: AWAY, jobPoint: JOB, nowMs: NOW })!
    expect(f.proof).toBe('strong')
    expect(plainSentence(f.sentence)).toBe('Taken Tue Dec 8 at 2:41 pm, 1.2 miles from the job.')
    expect(sentenceParts(f.sentence).filter((p) => typeof p !== 'string')).toEqual([
      { kind: 'when', text: 'Tue Dec 8 at 2:41 pm' },
      { kind: 'miles', text: '1.2 miles' },
    ])
    expect(f.source).toBe(PHOTO_FACTS_WORDS.ownTimeAndPlace)
    expect(f.who).toBe('')
  })

  it('a time of its own and no place kept', () => {
    const f = photoFacts({ takenAt: TAKEN, timeFrom: 'file', point: null, jobPoint: JOB, nowMs: NOW })!
    expect(f.proof).toBe('strong')
    expect(plainSentence(f.sentence)).toBe('Taken Tue Dec 8 at 2:41 pm.')
    expect(f.source).toBe('The camera’s own time. No place was kept.')
  })

  it('a place that was not measured stays out of the sentence and is not called missing', () => {
    const f = photoFacts({ takenAt: TAKEN, timeFrom: 'file', point: ON_LOT, jobPoint: null, nowMs: NOW })!
    expect(plainSentence(f.sentence)).toBe('Taken Tue Dec 8 at 2:41 pm.')
    expect(f.place).toEqual({ kind: 'not_measured' })
    expect(f.source).toBe(PHOTO_FACTS_WORDS.ownTimeAndPlace)
  })

  it('the weak case: no time of its own and no place', () => {
    const f = photoFacts({ takenAt: REACHED, timeFrom: 'upload', point: null, jobPoint: JOB, byName: ' Marco Ellison ', nowMs: NOW })!
    expect(f.proof).toBe('weak')
    expect(plainSentence(f.sentence)).toBe('Received Wed Dec 9 at 8:02 am.')
    expect(f.source).toBe('The photo carried no time and no place. This is when it reached us.')
    expect(f.who).toBe('sent by Marco Ellison')
  })

  it('the weak case keeps the place out of its sentence and says it as the phone’s', () => {
    const onLot = photoFacts({ takenAt: REACHED, timeFrom: 'upload', point: ON_LOT, jobPoint: JOB, nowMs: NOW })!
    expect(plainSentence(onLot.sentence)).toBe('Received Wed Dec 9 at 8:02 am.')
    expect(onLot.source).toBe('The photo carried no time of its own. This is when it reached us. The phone was on the job’s lot then.')
    const away = photoFacts({ takenAt: REACHED, timeFrom: 'upload', point: AWAY, jobPoint: JOB, nowMs: NOW })!
    expect(away.source).toBe('The photo carried no time of its own. This is when it reached us. The phone was 1.2 miles from the job then.')
    const unmeasured = photoFacts({ takenAt: REACHED, timeFrom: 'upload', point: ON_LOT, jobPoint: null, nowMs: NOW })!
    expect(unmeasured.source).toBe('The photo carried no time of its own. This is when it reached us.')
  })

  it('a photo from before the app kept where its time came from claims nothing of the time', () => {
    for (const timeFrom of [null, undefined] as const) {
      const f = photoFacts({ takenAt: TAKEN, timeFrom, point: ON_LOT, jobPoint: JOB, byName: 'Marco Ellison', nowMs: NOW })!
      expect(f.proof).toBe('unknown')
      expect(plainSentence(f.sentence)).toBe('Taken Tue Dec 8 at 2:41 pm, on the job’s lot.')
      expect(f.source).toBe('This photo is from before the app kept where a time came from.')
      expect(f.source).not.toMatch(/camera|Received/)
      expect(f.who).toBe('by Marco Ellison')
    }
    const bare = photoFacts({ takenAt: TAKEN, timeFrom: null, nowMs: NOW })!
    expect(plainSentence(bare.sentence)).toBe('Taken Tue Dec 8 at 2:41 pm.')
    expect(bare.source).toBe('This photo is from before the app kept where a time came from. No place was kept.')
  })

  it('draws nothing for a photo whose time does not parse', () => {
    expect(photoFacts({ takenAt: '', timeFrom: 'file', point: ON_LOT, jobPoint: JOB })).toBeNull()
    expect(photoFacts({ takenAt: null, timeFrom: 'upload' })).toBeNull()
  })
})

describe('photoFactsStamp', () => {
  it('prints the sentence and where it came from on one line, with the year and without the name', () => {
    const f = photoFacts({ takenAt: TAKEN, timeFrom: 'file', point: ON_LOT, jobPoint: JOB, byName: 'Marco Ellison' })!
    expect(photoFactsStamp(f)).toBe('Taken Tue Dec 8, 2026 at 2:41 pm, on the job’s lot · the camera’s own time and place')
    expect(photoFactsStamp(f)).not.toContain('Marco')
  })

  it('prints a weak proof in its own words', () => {
    const f = photoFacts({ takenAt: REACHED, timeFrom: 'upload', byName: 'Marco Ellison' })!
    expect(photoFactsStamp(f)).toBe('Received Wed Dec 9, 2026 at 8:02 am · the photo carried no time and no place. This is when it reached us')
  })

  it('carries no value marks onto paper', () => {
    const f = photoFacts({ takenAt: TAKEN, timeFrom: 'file', point: AWAY, jobPoint: JOB })!
    expect(photoFactsStamp(f)).toBe('Taken Tue Dec 8, 2026 at 2:41 pm, 1.2 miles from the job · the camera’s own time and place')
    expect(photoFactsStamp(f)).not.toMatch(/[⟪⟫|]/)
  })
})

describe('the words a taker and the office read', () => {
  it('names the retake and the filter as the card does', () => {
    expect(PHOTO_FACTS_WORDS.shotNoTime).toBe('This picture carried no time of its own. Take it with the camera for a proof.')
    expect(PHOTO_FACTS_WORDS.takeAgain).toBe('Take it again')
    expect(PHOTO_FACTS_WORDS.filterNoTime).toBe('No time of its own')
  })
})

describe('photoProofOfRow, the line under an opened photo', () => {
  const row = { taken_at_from: 'file', taken_lat: ON_LOT.lat, taken_lng: ON_LOT.lng, taken_accuracy_m: ON_LOT.accuracyM }

  it('draws for a job photo and a report photo, and for no other kind', () => {
    expect(photoKeepsProof('job')).toBe(true)
    expect(photoKeepsProof('report')).toBe(true)
    for (const source of ['box', 'checklist', 'message', 'task', 'bid', '']) {
      expect(photoKeepsProof(source)).toBe(false)
      expect(photoProofOfRow({ source, takenAt: TAKEN, row, jobPoint: JOB, nowMs: NOW })).toBeNull()
    }
  })

  it('reads the row’s own columns: the camera’s time, on the lot', () => {
    const f = photoProofOfRow({ source: 'job', takenAt: TAKEN, byName: 'Marco Ellison', row, jobPoint: JOB, nowMs: NOW })!
    expect(f.proof).toBe('strong')
    expect(plainSentence(f.sentence)).toBe('Taken Tue Dec 8 at 2:41 pm, on the job’s lot.')
    expect(photoFactsSmallLines(f)).toEqual(['The camera’s own time and place · by Marco Ellison'])
  })

  it('says how far a report photo was from the job', () => {
    const away = { taken_at_from: 'file', taken_lat: AWAY.lat, taken_lng: AWAY.lng, taken_accuracy_m: AWAY.accuracyM }
    const f = photoProofOfRow({ source: 'report', takenAt: TAKEN, row: away, jobPoint: JOB, nowMs: NOW })!
    expect(plainSentence(f.sentence)).toBe('Taken Tue Dec 8 at 2:41 pm, 1.2 miles from the job.')
  })

  it('reads a picture with no time of its own as Received, and who sent it on a line of its own', () => {
    const f = photoProofOfRow({ source: 'job', takenAt: REACHED, byName: 'Marco Ellison', row: { taken_at_from: 'upload', taken_lat: null, taken_lng: null }, jobPoint: JOB, nowMs: NOW })!
    expect(f.proof).toBe('weak')
    expect(plainSentence(f.sentence)).toBe('Received Wed Dec 9 at 8:02 am.')
    expect(photoFactsSmallLines(f)).toEqual(['The photo carried no time and no place. This is when it reached us.', 'sent by Marco Ellison'])
  })

  it('says Received at the moment the row was made, not at the file’s own date', () => {
    // A screenshot saved on Dec 8 and added at a desk on Dec 9: its `taken_at` is the file's date.
    const f = photoProofOfRow({ source: 'job', takenAt: TAKEN, row: { taken_at_from: 'upload', created_at: REACHED }, jobPoint: JOB, nowMs: NOW })!
    expect(plainSentence(f.sentence)).toBe('Received Wed Dec 9 at 8:02 am.')
    // A camera's shot that waited a day for a signal keeps the camera's time.
    const kept = photoProofOfRow({ source: 'job', takenAt: TAKEN, row: { taken_at_from: 'file', created_at: REACHED }, jobPoint: JOB, nowMs: NOW })!
    expect(plainSentence(kept.sentence)).toBe('Taken Tue Dec 8 at 2:41 pm.')
    // A read that hands over no such moment falls back to the photo's time.
    const bare = photoProofOfRow({ source: 'job', takenAt: REACHED, row: { taken_at_from: 'upload', created_at: 'not a time' }, nowMs: NOW })!
    expect(plainSentence(bare.sentence)).toBe('Received Wed Dec 9 at 8:02 am.')
  })

  it('claims nothing of the time on a row from before the column', () => {
    const f = photoProofOfRow({ source: 'job', takenAt: TAKEN, byName: 'Marco Ellison', row: { taken_at_from: null, taken_lat: ON_LOT.lat, taken_lng: ON_LOT.lng, taken_accuracy_m: 6 }, jobPoint: JOB, nowMs: NOW })!
    expect(f.proof).toBe('unknown')
    expect(plainSentence(f.sentence)).toBe('Taken Tue Dec 8 at 2:41 pm, on the job’s lot.')
    expect(photoFactsSmallLines(f)).toEqual(['This photo is from before the app kept where a time came from.', 'by Marco Ellison'])
  })

  it('leaves the place out when the job has no saved point', () => {
    const f = photoProofOfRow({ source: 'job', takenAt: TAKEN, row, jobPoint: null, nowMs: NOW })!
    expect(plainSentence(f.sentence)).toBe('Taken Tue Dec 8 at 2:41 pm.')
    expect(photoFactsSmallLines(f)).toEqual(['The camera’s own time and place'])
  })

  it('draws nothing for a row that was not read: an unread photo is never called from before', () => {
    expect(photoProofOfRow({ source: 'job', takenAt: TAKEN, row: null, jobPoint: JOB, nowMs: NOW })).toBeNull()
    expect(photoProofOfRow({ source: 'job', takenAt: TAKEN, row: undefined, jobPoint: JOB, nowMs: NOW })).toBeNull()
    expect(photoProofOfRow({ source: 'job', takenAt: 'not a time', row, jobPoint: JOB, nowMs: NOW })).toBeNull()
  })
})
