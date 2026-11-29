import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8965',
  date: '2026-11-29',
  title: 'You are emailed when an outside company signs a paper you sent',
  kind: 'feature',
  highlights: [
    'When a supply house, a customer or another outside company signs a paper you emailed it, you now get a short email. It names the company, the paper, who signed and the day.',
    'The email names the site when the paper is for an address, and its link opens Documents → Agreements.',
    'It goes to whoever pressed Send email on that paper. A paper handed over as a link alone emails nobody.',
  ],
}

export default note
