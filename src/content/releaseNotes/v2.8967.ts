import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8967',
  date: '2026-11-29',
  title: 'Document builder: a certificate sent back stops counting',
  kind: 'fix',
  highlights: [
    'A trade’s insurance certificate that was marked good and then sent back no longer counts as the company’s insurance. Before, it still read as good.',
    'The company’s good certificate from before it counts again.',
    'When the company sends a newer file, it waits for a look as any new certificate does.',
  ],
}

export default note
