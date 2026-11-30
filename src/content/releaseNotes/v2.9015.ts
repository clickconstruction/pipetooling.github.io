import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9015',
  date: '2026-11-29',
  title: 'Agreements: a paper whose email did not go says so on its line',
  kind: 'fix',
  highlights: [
    'When the mail service refuses a signer’s address, the paper’s line now reads email did not go, with the day the paper was made. Before, it read Sent and never opened, though nobody was written to.',
    'The line reads so until an email goes, or until the signer opens the link.',
    'Send again on the line tries the email again. Copy the signing link hands the link over yourself.',
  ],
}

export default note
