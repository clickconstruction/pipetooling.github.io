import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8934',
  date: '2026-11-29',
  title: 'Signed forms: the office opens one that asks for no hidden number',
  kind: 'feature',
  highlights: [
    'An assistant can now open a signed form’s PDF when the form asks for no hidden number, such as a vendor’s secrecy agreement sent as a form.',
    'A form that holds a hidden number, such as a W-9 or a direct deposit form, still opens only for a dev, the controller and a pay-approved leader.',
    'So the office that sent a form can read what came back, and the packet for a site attaches its copy for them.',
  ],
}

export default note
