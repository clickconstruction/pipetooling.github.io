import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9614',
  date: '2026-12-09',
  title: 'An estimate whose email was refused stays a draft and says why',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'When the mail service refused the customer\'s address, the estimate still read "Sent" and "The link went to" that address. No email had left.',
    'Now the estimate stays a draft. The page says the email did not go, to which address, and why. Check the address and send again.',
    'The same holds for a change order sent for signature.',
    'The reason reads in plain words. The mail service\'s code marks and its pointer to its manual are left out.',
  ],
}

export default note
