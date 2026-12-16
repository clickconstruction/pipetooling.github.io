import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9284',
  date: '2026-12-03',
  title: 'Contract library: a paper’s blanks show as chips',
  kind: 'feature',
  highlights: [
    'Under the box a paper’s words are typed in, Blanks in this paper now shows each blank as a chip, with a count. A chip appears the moment you finish typing a blank.',
    'A blue chip is a blank the app fills, and it says where the value comes from. A grey chip with a dashed edge is a name in square brackets, which nobody fills.',
    'Press a chip to see that blank picked out in the words. Press it again to step to the next place it stands. Add a blank stands at the end of the strip.',
    'As the signer reads it draws a blank nobody fills as a ruled line with its name on it. The signer reads the line alone.',
  ],
}

export default note
