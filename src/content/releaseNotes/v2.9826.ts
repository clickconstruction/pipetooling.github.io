import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9826',
  date: '2026-12-15',
  title: 'The app opens even when a font does not arrive',
  kind: 'fix',
  highlights: [
    'A phone could stay on a blank white screen when the Lien Desk or any other page was opened. We could make it happen by holding back a font or icon file that comes from another company.',
    'Now the app opens without waiting for those files. If one is late, the page shows in a plain font first and changes when it arrives.',
    'This reaches a phone once it has this version. If a page is still white after that, please tell the office which page and which phone.',
  ],
}

export default note
