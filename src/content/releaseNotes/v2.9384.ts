import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9384',
  date: '2026-12-05',
  title: 'Quickfill on a phone: the round waits until it knows what is due',
  kind: 'fix',
  highlights: [
    'The first time Quickfill opened on a phone, the list could say most stations were due today for a few seconds. Round carried that count.',
    'It had read who marked each station last. It had not yet read how often each one is done.',
    'The list now says Loading until both are read. Then it shows what is really due.',
    'A phone that has opened Quickfill before still shows its saved round right away.',
  ],
}

export default note
