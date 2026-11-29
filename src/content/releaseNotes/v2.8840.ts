import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8840',
  date: '2026-11-29',
  title: 'The lowest layer of the code can be checked as a project of its own',
  kind: 'infra',
  highlights: [
    'Behind the scenes only. Nothing on any screen changes.',
    'The app’s code check holds more memory as the app grows. The plan is to check the lowest layer once and let the rest read its summary.',
    'This change sets that lowest layer up as a project of its own. Alone it checks in 45 seconds and holds about half the memory of the largest check today.',
    'Nothing uses the project yet. The next change switches the code check over to it.',
  ],
}

export default note
