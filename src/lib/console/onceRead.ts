/**
 * One of the Console's reads (punch list #463, step 3): on its way, answered or failed. A band's kernel turns an
 * answered read into a side and a failed one into words. No React, no Supabase.
 */
import { sideKey, type SideRead } from './consoleLoad'

export type OnceRead<T> = { status: 'reading' } | { status: 'ok'; value: T } | { status: 'failed' }

/** Said in place of a count and a press when a line's read failed. The page's retry line reads it again. */
export const READ_FAILED_WORDS = 'This count could not be read.'

export type BandSides = {
  /** Each read line's side, by `sideKey`. A line with no entry is still being read. */
  reads: Map<string, SideRead>
  /** A step whose read failed, by the step's key: the words drawn in place of a count and a press. */
  closed: Map<string, string>
}

/** Puts one read on the people's side of its step: a side when it answered, the failed words when it failed, nothing while it reads. */
export function putPeopleRead<T>(sides: BandSides, step: string, read: OnceRead<T>, toSide: (value: T) => SideRead): void {
  if (read.status === 'failed') sides.closed.set(step, READ_FAILED_WORDS)
  else if (read.status === 'ok') sides.reads.set(sideKey(step, 'people'), toSide(read.value))
}
