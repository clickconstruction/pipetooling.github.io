import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8983',
  date: '2026-11-29',
  title: 'Contract library: a paper’s own page shows every version and every copy sent',
  kind: 'feature',
  highlights: [
    'Each paper in the Contract library has History. It opens the paper’s own page in place of the list.',
    'Every version lists each wording the paper has had, who saved it and what changed. Open the words shows any of them.',
    'Every copy sent lists who each copy went to, when it was sent and signed, and which version it carries.',
    'A copy whose words were changed for one send says so.',
  ],
}

export default note
