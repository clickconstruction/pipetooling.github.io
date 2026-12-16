import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9802',
  date: '2026-12-15',
  title: 'Correct a contractor’s sent date in Edit Bid',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'Press the underlined sent date beside a contractor. Choose the right day and press Keep.',
    'Before saving, Escape cancels the change and leaves Edit Bid open.',
    'An older bid keeps its original sent date when you record a new contractor’s letter.',
  ],
}

export default note
