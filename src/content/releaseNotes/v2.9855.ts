import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9855',
  date: '2026-12-17',
  title: 'AI mode on Bids fits a phone',
  kind: 'feature',
  highlights: [
    'On a phone, a press on a bid’s name opens its details over the list. Close, Escape and the browser’s Back all return to the same bid in the list.',
    'Next bid moves to the one after it without going back to the list.',
    'Plans gives the drawing most of the phone’s screen. The sheet list and the plan links are behind one button, Sheets.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
}

export default note
