import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9215',
  date: '2026-12-02',
  title: 'A release that fails now tells someone',
  kind: 'infra',
  highlights: [
    'When a new build of the app failed to go live, nothing said so. On 2026-12-02 that went unseen for two hours while twenty-nine changes waited.',
    'A failed release now opens one notice for the developers, with how many changes wait behind it. A later failure adds a line to the same notice.',
    'The next release that goes live closes the notice by itself.',
  ],
}

export default note
