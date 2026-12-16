import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9606',
  date: '2026-12-09',
  title: 'Job photos: the office sends photos to the job’s customer',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'The Job photos window has a new press for the office, Send 2 photos to a contact…. It opens the send window from Messages, to the job’s customer and on the job.',
    'A text carries one link to the photos. The link is made only when the text goes, and you can turn it off under Shared from this job.',
    'An email carries the photos already filed in Drive, each under a plain name. A photo still being filed is left off with the reason, and the rest go.',
    'Nothing goes until Send as text or Send as email. A job at a secret site does not offer the press.',
  ],
}

export default note
