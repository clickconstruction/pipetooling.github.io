import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9623',
  date: '2026-12-09',
  title: 'A photo link sends only the job\'s own pictures',
  kind: 'fix',
  roles: ['dev', 'master_technician', 'assistant', 'controller', 'estimator'],
  highlights: [
    'A link to a job\'s photos sends a photo only when it is a picture in that job\'s own photo folders in Drive. The Job photos window already reads photos by that rule.',
    'A photo filed in a second folder of the job\'s own name still opens on its link.',
    'Where a photo is filed is written by the app\'s own sweep and by nothing else. The window writes the words, the stage and the Add press, as before.',
    'Nothing changes on the screen.',
  ],
}

export default note
