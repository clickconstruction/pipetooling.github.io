import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9609',
  date: '2026-12-09',
  title: 'A change on a job: the app keeps who it told',
  kind: 'infra',
  highlights: [
    'When a customer signs a change order, the app now keeps a receipt for each person on the job it told (punch list #494).',
    'The receipt holds the words that person was told. It also holds whether the push was sent, held for their hours, or reached no phone.',
    'A person who still owes the job a paper is not pushed. Their receipt waits until they sign.',
    'Nothing on a screen changes yet. The lines on the job and on the Job Mode card come next.',
  ],
}

export default note
