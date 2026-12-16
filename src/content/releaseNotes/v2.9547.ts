import type { ReleaseNote } from '../../lib/releaseNotes'

const note: ReleaseNote = {
  version: 'v2.9547',
  date: '2026-12-08',
  title: 'The Console: eleven more lines, counted by the Bridge’s own desks',
  kind: 'feature',
  highlights: [
    'On The Console, eleven more lines of the Sales, Build, Bill and Collect bands now show a count. Each is a number its desk on The Bridge already works out.',
    'Sales shows the bids past their answer day and the estimates sent with no answer. Build shows the jobs with nobody on them, the jobs waiting with a reason and the jobs with no percent.',
    'Bill shows the jobs with hours and no price, the jobs with work not billed and the bills marked billed with no send on file. Collect shows the payers to statement, the payers to call and the broken promises.',
    'The Console and The Bridge now read the books by the same code, so a line and its desk cannot show different numbers. A desk’s rows are read only while its band is open.',
  ],
}

export default note
