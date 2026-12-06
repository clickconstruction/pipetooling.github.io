import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9388',
  date: '2026-12-06',
  title: 'Schedule on a phone: the Day’s chips wait for the day',
  kind: 'fix',
  highlights: [
    'On the Schedule’s Day on a phone, the Crews, Office and Free chips read 0 for a few seconds while the day was loading.',
    'A chip now shows its name alone until the day is read, then its count.',
    'A chip still reads 0 when a group really has nobody in it.',
  ],
}

export default note
