import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8828',
  date: '2026-11-28',
  title: 'A window that asks first no longer draws its two answers alike',
  kind: 'fix',
  highlights: [
    'When the safe answer is the one that changes nothing, as with Not yet, that press is now the only filled one. The press that acts is outlined.',
    'Before, both were filled blue. It shows on Publish, on the switches in Settings that ask before they turn on, and about a dozen windows in all.',
    'A red window is as it was: the press that acts stays red.',
  ],
}

export default note
