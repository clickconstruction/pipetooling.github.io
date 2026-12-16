/**
 * The Scoreboard (punch list #466, step 2): its reads. One call hands over every plumbing permit of the five cities
 * for twelve months, and the two switches then count what is already held, so a press reads nothing. The rules are
 * in `scoreboardRead.ts` and `scoreboard.ts`. No logic here.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry, type SupabaseClientResult } from '../../utils/errorHandling'
import { RESEARCH_CITIES } from '../research/permitResearch'
import { loadRecordsStart } from '../research/permitResearchIo'
import { scoreSince } from './scoreboard'
import { parseScoreboardDoc, type ScoreboardDoc } from './scoreboardRead'

/** The cities the Scoreboard counts, in the order their chips are drawn. */
export const SCORE_CITIES: readonly string[] = RESEARCH_CITIES

/** PostgREST's "function not found": the window before the migration is pushed. */
function missingFunction(error: unknown): boolean {
  const e = error as { message?: string; code?: string } | null
  return e != null && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|function .* does not exist/i.test(e.message ?? ''))
}

/**
 * Every plumbing permit of the cities for the widest span, twelve months, and the commercial jobs beside them. Null
 * before the function is on the database, and the page then says so in place of a count.
 */
export async function loadScoreboardDoc(todayYmd: string): Promise<ScoreboardDoc | null> {
  try {
    const data = await withSupabaseRetry(
      async () => (await supabase.rpc('scoreboard_permits' as never, { p_cities: [...SCORE_CITIES], p_since: scoreSince(todayYmd, 'year') } as never)) as unknown as SupabaseClientResult<unknown>,
      'read the plumbing permits of the five cities',
    )
    return parseScoreboardDoc(data)
  } catch (e) {
    if (missingFunction(e)) return null
    throw e
  }
}

/** Where each city's records start, for the line that says how far back a count can see. */
export async function loadScoreRecordsStarts(): Promise<Array<{ city: string; recordsStartYmd: string | null }>> {
  return await Promise.all(SCORE_CITIES.map(async (city) => ({ city, recordsStartYmd: await loadRecordsStart(city) })))
}
