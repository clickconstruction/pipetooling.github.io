import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8999',
  date: '2026-11-29',
  title: 'New task: an account that is not in the people list starts with nobody picked',
  kind: 'fix',
  highlights: [
    'The New task window opens on you, or on the person a Send task press named. Nothing changes there.',
    'An account the people list leaves out, such as a robot’s seat, now opens with nobody picked. The bar says “Pick who it is for.” and Send waits for a person.',
    'Such a task used to go to one person the app picked by itself, so it could reach someone nobody chose.',
  ],
}

export default note
