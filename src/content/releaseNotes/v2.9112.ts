import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9112',
  date: '2026-11-30',
  title: 'Printed signing codes: make a code to print, with the day it ends and its limit',
  kind: 'feature',
  highlights: [
    'A job’s Documents tab and a development’s page have a new section, "Printed signing codes". Press "Make a code to print" for a code you can hang on a wall, for people who come by over days or weeks.',
    'You set the last day the code works, up to 90 days out, and how many papers it may make, from 1 to 500. Nothing is made until you press "Make the code".',
    'The window then shows the sheet and "Print the sheet" prints one page: our company, the paper, the code, the day it works through and who to ask. It never names the site. Print it before you close the window, since the sheet cannot be drawn again.',
    'The section lists the printed codes that still work for that site, with the day, how many papers each has made and who made it. "End" on your own code stops every sheet of it at once.',
  ],
}

export default note
