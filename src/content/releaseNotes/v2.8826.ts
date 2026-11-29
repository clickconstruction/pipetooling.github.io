import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8826',
  date: '2026-11-28',
  title: 'Document builder: turn a sent trade’s page back on from its own row',
  kind: 'fix',
  highlights: [
    'A row that was sent to, whose page is off, now has Turn their page on in the line that says why the send is grey.',
    'Before, that press showed only inside the send box, which a sent row never opens.',
    'Turning the page on sends nothing by itself. Send it again goes live once the page is on.',
  ],
}

export default note
