import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.8885',
  date: '2026-11-29',
  title: 'Signing a form: an address as six short lines, and a list to check before you sign',
  kind: 'feature',
  highlights: [
    'A mailing address on a form is asked as street, suite, city, state, ZIP and country, and the phone’s own address fill works on it.',
    'A phone box brings up the number keys and an email box the @ key. A box the office filled in ahead says so, and can be changed.',
    'Check your answers under the page lists everything that goes onto the form, with Change beside each line and a count of what is still needed.',
    'A form is not sent with an email that has no @ or an address with no city. The box is outlined with what to fix.',
  ],
}

export default note
