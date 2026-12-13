import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9736',
  date: '2026-12-13',
  title: 'Dev seat: a job’s lien claim can be set by hand',
  kind: 'feature',
  highlights: [
    'The dev seat can set a job’s lien claim by hand, or clear it, with a reason. It saves what the claim box on the Lien desk’s Monthly notices saves, so the desk shows the figure and the reason (punch list #513).',
    'The dry run says the amount worked out from the sent bills, the new claim, the reason and the claim line the affidavit would carry. Nothing is written until it is applied.',
    'The seat refuses once the affidavit is sent for approval, approved, held, filed or missed.',
    'Nothing changes on the Lien desk itself. Sending for approval, approving, signing, notarizing and recording stay with people.',
  ],
}

export default note
