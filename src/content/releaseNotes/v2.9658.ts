import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9658',
  date: '2026-12-10',
  title: 'Clock in: away from the job, the app asks where you are',
  kind: 'feature',
  highlights: [
    'When you clock in more than a quarter mile from the job, a sheet tells you how far and asks Where are you? (punch list #504).',
    'One tap answers: At the supply house, At the shop, On my way or Somewhere else. The answer is kept with that clock in.',
    'You are already clocked in when it asks. Closing the sheet with no answer never stops your clock.',
    'Nobody is asked on the lot, or when the phone gives no place or only a rough one. Nobody is followed between presses.',
  ],
}

export default note
