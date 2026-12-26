import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9905',
  date: '2026-12-25',
  title: 'The day editor on a phone: buttons you can press, and a note box that does not zoom the page',
  kind: 'fix',
  highlights: [
    'On a phone, Visual, Form, Change, + Add session, Not coming in, NCNS and Close are tall enough for a thumb. They were 16 to 36 px.',
    'The note box and the clock-in and clock-out boxes are large enough that an iPhone no longer zooms the page when you tap one.',
    'A session’s times wrap on the Form view, where they were cut short.',
    'This is the same editor on the Dashboard’s My Time and on People → Hours. A desk draws it as it did.',
  ],
}

export default note
