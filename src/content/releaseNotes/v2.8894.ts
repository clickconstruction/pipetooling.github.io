import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8894',
  date: '2026-11-29',
  title: 'Banking no longer offers the controller a press the bank sync refuses',
  kind: 'fix',
  highlights: [
    'Refresh from Mercury is a dev’s press. Banking offered it to the controller too, and each press came back refused.',
    'It is now drawn only for a dev: at the top of the page, in the Advanced menu, on an empty Ledger and in the account names window.',
    'An empty Ledger tells everyone else that Mercury’s rows come in by themselves.',
  ],
}

export default note
