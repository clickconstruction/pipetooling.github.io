import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9653',
  date: '2026-12-10',
  title: 'Job window → Bill: a line says which change order it came from',
  kind: 'feature',
  highlights: [
    'On a job’s Bill tab, a line that a change order put on the job now wears that change order’s number, such as CO 1.',
    'The number sits beside the line’s money words where you tick lines for a bill, so you can see what Bill it picked.',
    'Under the line’s words in Line Items, CO 1 › opens that change order. The job saves and closes first.',
    'A change order put on its job before December 8 left no mark on its lines, so those lines wear no number.',
  ],
}

export default note
