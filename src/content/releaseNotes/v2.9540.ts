import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9540',
  date: '2026-12-08',
  title: 'Signing page: Submit signature says what is missing',
  kind: 'fix',
  highlights: [
    'Pressing Submit signature with something missing now shows one message that names every missing thing, in the page’s order. It read as if nothing happened, because the red line sat off the screen (finding 1050).',
    'The page moves to the first missing thing and puts the cursor on it: the name, the drawing, where the copy goes or a box to tick.',
    'Each thing’s own red line stays as it was. The message is read out by a screen reader, in English and Spanish.',
  ],
}

export default note
