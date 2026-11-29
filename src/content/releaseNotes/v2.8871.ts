import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8871',
  date: '2026-11-29',
  title: 'Pipeline: a customer’s waiting line keeps its orange bar',
  kind: 'fix',
  highlights: [
    'In a job’s activity box on the Pipeline, a line from the customer sits on an orange tint with a bar down its left edge.',
    'The bar was cut off by the edge of the box. It now shows.',
    'No words moved, and every other line stays where it was.',
  ],
}

export default note
