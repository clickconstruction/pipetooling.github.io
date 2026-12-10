import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9663',
  date: '2026-12-10',
  title: 'Job window → Bill: a second Bill it adds to the lines already ticked',
  kind: 'fix',
  highlights: [
    'On a job’s Bill tab, Bill it on a change order now adds its lines to the ones already ticked. It used to untick them, so two change orders could not go on one bill.',
    'Press Bill it on each change order, then Bill the N picked. A line you ticked by hand stays ticked too, and a second press on the same row changes nothing.',
  ],
}

export default note
