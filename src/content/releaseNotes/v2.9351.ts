import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9351',
  date: '2026-12-04',
  title: 'Billing: Accounts Receivable leaves a held check alone',
  kind: 'feature',
  highlights: [
    'A deposit that is a check held for its bills no longer sits in Accounts Receivable\'s list or its count. It shows again with the hidden deposits.',
    'Accounts Receivable will not apply a held deposit to other bills. It says which check is held and that letting the hold go opens it again.',
    'A bill a check is held for cannot be marked paid a second time. A payment that fits in what is open past the hold is still taken.',
    'Nothing on your screens makes a held check yet. The Dashboard line that does comes in a later step.',
  ],
}

export default note
