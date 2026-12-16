import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9538',
  date: '2026-12-08',
  title: 'Signing code: the three steps each sit on one line',
  kind: 'fix',
  highlights: [
    'On the page a signing code opens, the first step read *Your name* on two lines beside *Read* and *Sign* on one. It now reads *Name*, so the three steps look alike (finding 1045, punch list #471).',
    'In Spanish the steps read *Nombre*, *Leer* and *Firmar*, one line each.',
    'On a phone narrower than 375 each number sits over its word, so no word is cut in two.',
    'The box under the steps still reads *Your full name*.',
  ],
}

export default note
