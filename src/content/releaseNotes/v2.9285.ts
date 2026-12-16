import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9285',
  date: '2026-12-03',
  title: 'Contract library: each blank is coloured where you type it',
  kind: 'feature',
  highlights: [
    'The box a paper’s words are typed in now colours each blank in its place. The colour lands the moment you finish typing the blank.',
    'Blue is a blank the app fills. Grey is a name in square brackets, which nobody fills. Amber is a blank nothing fills yet. Each matches its chip under the box.',
    'The box is still the plain text box. Typing, the cursor, undo and a phone’s keyboard work as before.',
  ],
}

export default note
