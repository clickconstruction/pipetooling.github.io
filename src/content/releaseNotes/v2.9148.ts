import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9148',
  date: '2026-12-01',
  title: 'Pay: the groundwork for the day pay is counted from',
  kind: 'fix',
  highlights: [
    'Settle up counts hours that sit on no pay report as money owed, for all time. The firm began counting pay on one day, and the app could not be told which.',
    'This lays the place where that day is kept. A dev or the controller will be able to set it. Nothing on a screen changes yet.',
    'The day will set aside hours only. A charge or a payment dated before it still counts.',
  ],
}

export default note
