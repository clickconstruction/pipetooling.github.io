import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8960',
  date: '2026-11-29',
  title: 'A new version downloads about a third fewer files to your device',
  kind: 'fix',
  highlights: [
    'After each update, every phone and computer was also downloading the share page of every help guide. The app never opens those pages from the device.',
    'They are no longer downloaded ahead, so a new version is ready sooner and uses less data.',
    'A guide’s share link works as before: it shows its card when texted and opens the guide when tapped. It needs a signal, as any link does.',
  ],
}

export default note
