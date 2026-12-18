import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9859',
  date: '2026-12-17',
  title: 'AI mode’s Plans searches the drawings',
  kind: 'feature',
  highlights: [
    'Plans in AI mode has the same tools as the Plans button in Human. Type a word or a question and the plans say which sheets hold it.',
    'The fixture schedules, the flagged notes and the questions asked on the bid are there too, with Ask the robot to look.',
    'On a phone, press Sheets to reach the search and the sheet list.',
    'A bid with no drawings shows Add plans, which opens the bid on its plans field.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
}

export default note
