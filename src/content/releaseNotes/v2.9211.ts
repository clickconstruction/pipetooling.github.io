import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9211',
  date: '2026-12-02',
  title: 'The check a new build passes before it goes live is one tested script',
  kind: 'infra',
  highlights: [
    'Before a new build of the app goes live, a check reads the built page. It wants the page\'s files in place and the page pointing at its built code.',
    'That check was a few lines only the release step ran, and nothing tested them. On 2026-12-02 one of them stopped every release for two hours.',
    'The check is now one script with a test for each thing it refuses. It reads the same things as before, so nothing changes in the app.',
  ],
}

export default note
