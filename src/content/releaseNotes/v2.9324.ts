import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9324',
  date: '2026-12-04',
  title: 'The Console: the Sales band shows the GCs to call and the papers waiting on a signature',
  kind: 'feature',
  highlights: [
    'On The Console, the Sales band now shows two counts: the builders with a promised call that is due, and the jobs whose agreement is sent and not signed.',
    'Each count is the one its own page works out, so the Console and the Dashboard cannot show two numbers.',
    'A count that could not be read says so on its line, and Retry reads it again.',
  ],
}

export default note
