import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9865',
  date: '2026-12-23',
  title: 'Jobs → Subs opens on Pay',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'Jobs → Subs now opens on Pay, the view that says who we owe. Before, it opened on Work.',
    'The switch reads Pay, Work, Ledger, in that order. Nothing inside the three views changed.',
    'A link to a work order still opens Work, and so does the email about a sub’s progress on a job you watch.',
  ],
}

export default note
