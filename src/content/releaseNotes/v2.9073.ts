import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9073',
  date: '2026-11-30',
  title: 'Signing code: the page a scan opens',
  kind: 'feature',
  highlights: [
    'A signing code now opens a page of its own, with no login. It says who is showing the code and which paper they ask for.',
    'The person types a full name, a company if they have one, and an email or a mobile number. Then they read and sign on the signing page every paper uses.',
    'The page reads in English or Spanish, and names no site.',
    'A code that has ended says so and nothing else. No press in the app shows a code yet: that follows.',
  ],
}

export default note
