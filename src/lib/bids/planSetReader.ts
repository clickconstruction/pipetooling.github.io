import { supabase } from '../supabase'

/** The PDF of a bid's plan set, through the signed-in `plan-fetch`. A refusal, or an answer that is no file, throws. */
export async function readPlanSet(bidId: string, signal?: AbortSignal): Promise<Blob> {
  const { data, error } = await supabase.functions.invoke('plan-fetch', { body: { bid: bidId }, signal })
  if (error) throw error
  if (!(data instanceof Blob) || !data.size) throw new Error('The answer was not a PDF.')
  return data
}

export type PlanSetReader = {
  /** The set. `again` asks for a new copy, after one that would not open. */
  read: (again?: boolean) => Promise<Blob>
  stop: () => void
}

/**
 * One reading of a set for everything on a screen that needs it: the drawing, and the words of a set no robot has read.
 * A set can be tens of megabytes, so it is asked for once. A reading that failed is not kept.
 */
export function planSetReader(bidId: string, readSet = readPlanSet): PlanSetReader {
  let kept: { set: Promise<Blob>; abort: AbortController } | null = null
  const stop = () => {
    kept?.abort.abort()
    kept = null
  }
  return {
    stop,
    read(again = false) {
      if (again) stop()
      if (!kept) {
        const abort = new AbortController()
        const mine = { abort, set: readSet(bidId, abort.signal) }
        kept = mine
        mine.set.catch(() => {
          if (kept === mine) kept = null
        })
      }
      return kept.set
    },
  }
}
