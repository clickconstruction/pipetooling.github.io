import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9297',
  date: '2026-12-03',
  title: 'A new version is ready: a line above the app’s bar, where it covers nothing',
  kind: 'feature',
  highlights: [
    'A new version is ready is now a line at the top of the page, above the app’s bar, with Reload and Not now. It pushes the page down by its own height, so it no longer sits over a button at the foot of the screen.',
    'The line stays where it is when a window or a sheet opens. It goes only when you press Not now or the app reloads.',
    'Reload over words you typed still warns first, on a pill at the foot of the screen, and the line keeps its place while it does.',
    'On a page with no app bar, such as sign-in or a page a customer signs, the notice is the pill it always was.',
  ],
}

export default note
