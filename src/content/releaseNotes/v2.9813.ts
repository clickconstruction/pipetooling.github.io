import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9813',
  date: '2026-12-15',
  title: 'Retry a pay calendar that could not load',
  kind: 'fix',
  highlights: [
    'If payment history fails to load, press Retry. The calendar waits for a successful read before showing dates or letting you save.',
    'If you open another Dispatch request while a save finishes, the first save stays with its own request and leaves the new calendar open.',
  ],
}

export default note
