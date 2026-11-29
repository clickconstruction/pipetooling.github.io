import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8848',
  date: '2026-11-28',
  title: 'Bid photos: rename a photo where it sits, and remove one with an Undo',
  kind: 'feature',
  highlights: [
    'Press a photo’s name in a bid’s photos to rename it. The file in Drive takes the new name too.',
    'Press ⋯ on a photo for Rename, Open in Drive, Download and Remove. A removed photo goes to Drive’s trash for 30 days, and Undo puts it back.',
    'Press Select to pick several photos and remove them with one press. A photo that cannot be removed stays, with its reason.',
    'You can change a photo you added. The office can change any photo.',
  ],
}

export default note
