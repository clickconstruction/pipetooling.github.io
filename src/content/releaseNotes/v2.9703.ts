import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9703',
  date: '2026-12-10',
  title: 'Under the hood: one sentence for when and where a photo was taken',
  kind: 'infra',
  highlights: [
    'Groundwork for photo proof. The app can now write one sentence a customer can read of a photo, such as Taken Tue Dec 8 at 2:41 pm, on the job’s lot, with a small line saying where the time and the place came from.',
    'A picture with no time of its own, such as a screenshot, reads Received and says so. The place is words, on the job’s lot or 1.2 miles from the job, never an address.',
    'Nothing changes on any screen yet. The line under an opened photo comes next.',
  ],
}

export default note
