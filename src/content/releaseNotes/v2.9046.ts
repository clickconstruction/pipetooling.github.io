import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9046',
  date: '2026-11-30',
  title: 'Sub NDA: the ground for answering the levels a GC picked for a job',
  kind: 'infra',
  roles: ['dev'],
  highlights: [
    'When a GC sets the levels of a job’s Sub NDA, those levels are to wait on our approval. This lays the ground for that.',
    'The database gains a place to keep our answer: the levels kept, as we left them, or declined, with why. Only a dev or the controller can answer.',
    'A GC’s picks now stay with the job they were picked for, even when the same GC is later asked about another job.',
    'Nothing on any screen changes yet. The review of a GC’s levels comes next.',
  ],
}

export default note
