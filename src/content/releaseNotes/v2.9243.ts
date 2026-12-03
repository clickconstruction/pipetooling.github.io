import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9243',
  date: '2026-12-02',
  title: 'Signing: the new-version notice waits while a paper is open to be signed',
  kind: 'fix',
  highlights: [
    'A person signing a paper saw the app\'s own notice, A new version is ready, with Reload and Not now, over the paper.',
    'On a signing code\'s page and on a signing link\'s page, the notice now waits while the paper is open.',
    'It comes back once the paper is signed or the page is left. Nothing changes on any other page.',
  ],
}

export default note
