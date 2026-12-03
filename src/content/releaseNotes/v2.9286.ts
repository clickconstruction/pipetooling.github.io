import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9286',
  date: '2026-12-03',
  title: 'Contract library: change a blank from its chip',
  kind: 'feature',
  highlights: [
    'Press a chip under the box and a menu opens under the strip. The blank is still picked out in the words.',
    'For a blank nobody fills: Fill it from… turns it into a blank the app fills, Rename gives it another name, and Take it out removes it.',
    'For a blank the app fills: Change what fills it… and Take it out. Every place the blank stands follows.',
    'Rename turns the chip into its own field with Keep and Cancel. Take it out asks first and says how many places the blank stands in.',
  ],
}

export default note
