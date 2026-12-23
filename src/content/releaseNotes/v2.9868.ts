import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9868',
  date: '2026-12-23',
  title: 'On Pay, a missing agreement is a chip, and each sheet says its day',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'On Jobs → Subs → Pay, a person owed on a handshake now wears a No agreement chip. The red striped bar is gone, and Draft a work order… is a quiet button.',
    'The pay rule did not change. Money with nothing signed is still not payable, and the No agreement filter still lists those sheets.',
    'A sheet paid in full with nothing signed still reads Paid · no agreement, now in green. Nothing is left to chase on it.',
    'Every sheet row says its own day, like sheet of Nov 13. Two sheets on one job no longer read the same.',
  ],
}

export default note
