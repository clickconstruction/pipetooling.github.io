import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9803',
  date: '2026-12-15',
  title: 'Know what happens when you take an ask back',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'In GC projects, Take the ask back now explains when the ask is deleted and when it stays on file as withdrawn.',
    'An email about the ask counts even if it does not appear on the board. Taking the ask back sends no email.',
  ],
}

export default note
