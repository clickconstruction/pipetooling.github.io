import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9226',
  date: '2026-12-02',
  title: 'Permits: the rules behind a sheet of what we want that can be changed',
  kind: 'feature',
  highlights: [
    'The skim sorts every permit into three bands by one sheet of rules. This is the working behind changing a value on that sheet. Nothing on a screen changes yet.',
    'A changed number will say, before it is kept, how many permits on the skim it would move and between which bands.',
    'A number that makes no sense will be refused in words, so no permit can fall between two bands.',
    'Every change will be kept with who made it and when, and can be undone.',
  ],
}

export default note
