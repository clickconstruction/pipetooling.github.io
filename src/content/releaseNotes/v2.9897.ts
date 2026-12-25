import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9897',
  date: '2026-12-25',
  title: 'People, Users on a phone opens on people, and every press takes a fingertip',
  kind: 'feature',
  highlights: [
    'On a phone, People, Users now lists the groups that hold people first. Before, a card for every group with nobody in it could fill the first screen.',
    'The groups with nobody in them are one line under the list. Press it and each group has + Add and + Hire.',
    'The search box, + Hire, the ⋯ beside it, the filter chips and each group’s + Add are now tall enough for a fingertip.',
    'The filter chips keep the one you picked in view, with an arrow where the row goes on.',
  ],
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
}

export default note
