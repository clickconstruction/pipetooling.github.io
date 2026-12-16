import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9050',
  date: '2026-11-30',
  title: 'Documents: Bids, Estimates and Supply invoices sort by address too',
  kind: 'feature',
  highlights: [
    'The Bids, Estimates and Supply invoices lists under Documents → Records now have Sort, with Newest first and By address, as Jobs does.',
    'An estimate stands under the address it names, or under its linked job’s address.',
    'A supply invoice stands under the address of each job it is split over. One split over two jobs shows under both.',
    'A row with no address is not dropped: it stands last, under No address.',
  ],
}

export default note
