import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9098',
  date: '2026-11-30',
  title: 'Signing code: a screen reader says each box’s name on the page a scan opens',
  kind: 'fix',
  highlights: [
    'The page a signing code opens asks for a name, a company, an email and a mobile number. A screen reader read each box’s hint as part of its name, or gave it no name at all.',
    'Each box now has a name of its own: Your full name, Your company, Your email, Or your mobile number. The hint under a box is read after the name, and so is a box’s refusal.',
    'Nothing looks different, and the words are the same in English and in Spanish.',
  ],
}

export default note
