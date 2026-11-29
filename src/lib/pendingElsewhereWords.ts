/**
 * The count of pending sessions outside the open week, said by itself, for a week that holds no pending session
 * (finding 565). The Approvals count is over every week and the lists are the open week's, so the page could read
 * seven waiting and show none, with nothing to join the two: `describePendingOutsideVisibleWeek`'s suffix rides on a
 * banner that is not drawn for an empty week.
 *
 * It is a file of its own, beside `payWeekAnchor.ts`, because that kernel is copied into the edge functions
 * (`gen:edge-kernels`): a line added there changes a function's source and owes a deploy. These words are the
 * page's alone.
 */
export function describePendingElsewhereAlone(outside: number | null, visibleRangeEndYmd: string, todayYmd: string): string {
  if (outside == null || outside <= 0) return ''
  const where = visibleRangeEndYmd >= todayYmd ? 'earlier weeks' : 'other weeks'
  return `${outside} session${outside === 1 ? ' waits' : 's wait'} in ${where}.`
}
