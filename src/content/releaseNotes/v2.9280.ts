import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9280',
  date: '2026-12-03',
  title: 'The Bridge: a step\'s window has an address of its own (punch list #463, step 3)',
  kind: 'feature',
  roles: ['dev', 'master_technician'],
  highlights: [
    'On the Bridge, Break it down on a step now puts the step in the address. Copy the address and it opens the Bridge with that window up.',
    'Closing the window takes the step off the address again.',
    'The coming Console page will use these addresses, so a press on a Build, Bill or Collect step opens the window itself and not only the Bridge.',
  ],
}

export default note
