import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9256',
  date: '2026-12-02',
  title: 'The Bridge and The Punch list share a row of tabs',
  kind: 'feature',
  highlights: [
    'A row of two tabs now sits at the top left of the Bridge and of the Punch list. The blue tab is the page you are on.',
    'The Punch list has a way back to the Bridge. Each tab is still a page with its own address, so Back and saved links work as before.',
    'The compass in the header stays lit on both pages. The Punch list press in the Bridge’s corner is gone, since the tab is the door.',
    'On a phone the tabs read Bridge and Punch list, on one line.',
  ],
  roles: ['dev', 'master_technician'],
}

export default note
