import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9869',
  date: '2026-12-24',
  title: 'A clock can carry past midnight for someone who works late',
  kind: 'feature',
  roles: ['dev', 'master_technician', 'assistant', 'controller'],
  highlights: [
    'A person’s desk has a new line, Past midnight, under Hours & approvals. Tick Clock carries past midnight for someone who often works across it. It is off for everyone until you do.',
    'At 11:59 PM their session ends as it does for everyone, and a new one starts at 12:00 AM on the same job. The hours land on the right day, and no time between the two is lost.',
    'A session the app started at midnight is not carried a second night, so a forgotten clock out costs one more day at most.',
    'In the approvals list each half of the night says what it is: carried on past midnight, or started by the app at midnight.',
  ],
}

export default note
