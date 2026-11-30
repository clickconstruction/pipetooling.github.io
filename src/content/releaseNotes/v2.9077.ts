import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9077',
  date: '2026-11-30',
  title: 'Papers with a company: a line says when its email did not go',
  kind: 'fix',
  highlights: [
    'When the mail service refuses a signer’s address, the paper’s line on the company’s own record now reads email did not go, with the day the paper was made. Before, it read never opened and Sent.',
    'Papers for this site says the same, on a job’s Documents tab and on a development’s page.',
    'The line reads as any other once an email goes or the signer opens the link.',
  ],
}

export default note
