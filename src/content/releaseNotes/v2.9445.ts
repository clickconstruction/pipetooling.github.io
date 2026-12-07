import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9445',
  date: '2026-12-07',
  title: 'Contract library: a packet keeps its templates',
  kind: 'fix',
  highlights: [
    'Assigning a packet no longer hands out a template it holds. The person gets the packet’s papers in use, and the template stays in the library.',
    'Assign packets lists what each packet hands out, and says how many templates stay behind.',
    'A person who has the packet is no longer shown as owing its template, on their line or on the template’s card.',
    'In the library’s Packets tab a template’s line says Template. Ticking it into a packet people already have makes no copy for them.',
  ],
}

export default note
