/**
 * The Scoreboard (punch list #466, step 4): the reads of `scoreboard_months`, the record the morning pull keeps.
 * The page reads the months of its line and last month's places. The Bridge's row of tabs reads the newest row once
 * a session, for the value on the Scoreboard's tab. The rules are in `scoreboardMonths.ts`. No logic here.
 *
 * The table is not in the generated types until the types change that follows its push, so each read names it by hand.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry, type SupabaseClientResult } from '../../utils/errorHandling'
import { SCORE_LINE_MONTHS, monthOfDay, monthsBefore, parseMonthPlaces, parseScoreMonths, type ScoreMonth } from './scoreboardMonths'

const TABLE = 'scoreboard_months' as never

/** PostgREST's "no such table": the window before the migration is pushed. */
function missingTable(error: unknown): boolean {
  const e = error as { message?: string; code?: string } | null
  return e != null && (e.code === 'PGRST205' || e.code === '42P01' || /could not find the table|relation .* does not exist/i.test(e.message ?? ''))
}

/** What the page holds of the record: the months of its line, and every plumber's place last month. */
export type ScoreMonthsRead = { rows: ScoreMonth[]; lastMonthPlaces: Record<string, number> }
export const NO_SCORE_MONTHS: ScoreMonthsRead = { rows: [], lastMonthPlaces: {} }

/** The months of the line that ends today, and last month's places. Nothing before the table is on the database. */
export async function loadScoreMonths(todayYmd: string): Promise<ScoreMonthsRead> {
  const thisMonth = monthOfDay(todayYmd)
  try {
    const [rows, last] = await Promise.all([
      withSupabaseRetry(
        async () =>
          (await supabase
            .from(TABLE)
            .select('month, as_of, place, plumbers')
            .gte('month', monthsBefore(thisMonth, SCORE_LINE_MONTHS - 1))
            .order('month', { ascending: true })) as unknown as SupabaseClientResult<unknown>,
        'read our place by month',
      ),
      withSupabaseRetry(
        async () => (await supabase.from(TABLE).select('places').eq('month', monthsBefore(thisMonth, 1)).maybeSingle()) as unknown as SupabaseClientResult<{ places?: unknown } | null>,
        'read last month’s places',
      ),
    ])
    return { rows: parseScoreMonths(rows), lastMonthPlaces: parseMonthPlaces(last?.places) }
  } catch (e) {
    if (missingTable(e)) return NO_SCORE_MONTHS
    throw e
  }
}

let newestHeld: Promise<ScoreMonth | null> | null = null
let newestKnown: ScoreMonth | null | undefined

async function readNewest(): Promise<ScoreMonth | null> {
  const rows = await withSupabaseRetry(
    async () => (await supabase.from(TABLE).select('month, as_of, place, plumbers').order('month', { ascending: false }).limit(1)) as unknown as SupabaseClientResult<unknown>,
    'read our place for the Scoreboard’s tab',
  )
  return parseScoreMonths(rows)[0] ?? null
}

/**
 * The newest month on record, read once a session and shared by every page that draws the row of tabs. A read that
 * fails answers null and is not kept, so the next page asks again: a tab is no place for an error.
 */
export function loadNewestScoreMonth(): Promise<ScoreMonth | null> {
  if (!newestHeld) {
    const mine: Promise<ScoreMonth | null> = (async () => readNewest())().then(
      (row) => {
        newestKnown = row
        return row
      },
      () => {
        if (newestHeld === mine) newestHeld = null
        return null
      },
    )
    newestHeld = mine
  }
  return newestHeld
}

/** The newest month as already read this session, so a page drawn later starts with the tab's value. Undefined before the first read lands. */
export function newestScoreMonthKnown(): ScoreMonth | null | undefined {
  return newestKnown
}

/** For tests: forget what the session read. */
export function forgetNewestScoreMonth(): void {
  newestHeld = null
  newestKnown = undefined
}
