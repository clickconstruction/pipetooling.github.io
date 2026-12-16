import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9348',
  date: '2026-12-04',
  title: 'Billing: a held check is counted when the bank makes it good',
  kind: 'feature',
  highlights: [
    'A check held for its bills is now counted by itself once the bank has posted it and its day has come. Each bill gets its payment, dated that day.',
    'A check that comes back before then is never counted, so nothing has to be undone. One the bank could not read goes back in the drawer with its hold.',
    'A bill that was paid another way in the meantime is left alone, with the reason, so nothing is counted twice.',
    'Nothing on your screens makes a held check yet. The Dashboard line that does comes in a later step.',
  ],
}

export default note
