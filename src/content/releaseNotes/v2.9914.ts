import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9914',
  date: '2026-12-27',
  title: 'People, Pay names the login when Payroll is not on it',
  kind: 'fix',
  highlights: [
    'A login with no pay access has Hours alone under People, Pay. The page now says so, in one grey line under the sections.',
    'The line names who is signed in and their role. So a phone that holds a second login is plain to see.',
    'It says who Payroll opens for: a dev, the controller and a pay-approved leader. A login with pay access sees no line.',
  ],
}

export default note
