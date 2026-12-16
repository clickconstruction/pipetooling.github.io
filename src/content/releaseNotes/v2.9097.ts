import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9097',
  date: '2026-11-30',
  title: 'Signing: a paper that changed while it was open has a Reload press',
  kind: 'fix',
  highlights: [
    'A signer whose paper changed while they had it open was told to reload to read the new version. The page had no press for it, so on a phone they had to find the browser’s own reload.',
    'A Reload press now stands under that sentence. It reads the paper again on the same page.',
    'The agree box comes back unticked, so the signer agrees to the words now shown. The name they typed is kept.',
  ],
}

export default note
