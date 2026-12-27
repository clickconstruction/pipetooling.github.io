import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9915',
  date: '2026-12-27',
  title: 'The schedule, bank lines and customers: the database checks who is reading once per list',
  kind: 'fix',
  highlights: [
    'The schedule, the bank lines and the customer list were slow to load. The database checked who was reading again for every row.',
    'It now checks once per list. On the live data a schedule read took 0.3 to 0.6 seconds and a bank read 0.2 to 0.4 seconds.',
    'With the check made once, the same schedule and customer reads ran in about 2 milliseconds for the office in a trial on the live data.',
    'Who can see which customer, schedule block and bank line is exactly as before. It takes effect once the database change is pushed.',
  ],
}

export default note
