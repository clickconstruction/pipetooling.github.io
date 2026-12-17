import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9848',
  date: '2026-12-17',
  title: 'AI mode on Bids says what it could not read',
  kind: 'fix',
  highlights: [
    'When the robot’s questions, the robot’s work, Astra’s work or the steps on file cannot be read, a box over the list names what is missing and why.',
    'After a lost signal the box offers Retry, and the board reads again by itself when the signal is back.',
    'The board no longer says 0 need attention when it could not find out. It shows the count once every part behind it has been read.',
    'Refresh now reads the robot’s questions and its work again, so a question answered elsewhere goes away.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
}

export default note
