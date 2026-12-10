import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9643',
  date: '2026-12-09',
  title: 'GC schedule: Tell the trades also tells a company of a signed change order and an answered RFI',
  kind: 'feature',
  highlights: [
    'Tell the trades now counts a company that was not told of a change order the owner signed or of an RFI that was answered, and it shows on a schedule nobody has moved (punch list #494).',
    'The window is titled Tell the trades what changed and shows each change as its own email under the company’s dates.',
    'A change order the trade was already emailed to sign is not emailed again. The company is saved as told, and its portal lists the change under Changed since you last opened.',
    'An email that fails holds nothing else back. The window names the change that was not told and says why.',
  ],
}

export default note
