/**
 * Permits, the answers teach the sheet (punch list #464, step 5): the one read. Every commercial permit
 * a person answered in the window, in every city, dealt as the skim would deal it on the day of its
 * answer. It reads only. The permits' read is the skim's own, asked for the rows that hold an answer.
 */
import { supabase } from '../supabase'
import { fetchAllRows } from '../supabasePaging'
import { formatErrorMessage, type SupabaseClientResult } from '../../utils/errorHandling'
import { calendarYmdInAppTzFromIso, startOfYmdInAppTzMs, ymdAddDays } from '../../utils/dateUtils'
import { resolveOfficeAnchor } from '../officeAddressSettings'
import { skimBuilderContext } from './permitBuilders'
import { scoresMiles } from './permitCityDoors'
import { RESEARCH_CITIES, contactKeys, type ContactHistory, type ResearchPermitRow } from './permitResearch'
import { loadContactHistory } from './permitResearchIo'
import { skimScore } from './permitSkim'
import { LESSON_DAYS, standingAnswer, type SheetAnswer } from './sheetLessons'

/** The answers the lessons count. A permit a plumber took is no answer on its fit. */
const ANSWERS = ['look', 'approach', 'not_for_us'] as const

type Narrowed = PromiseLike<SupabaseClientResult<ResearchPermitRow[]>> & { range(from: number, to: number): Narrowed; in(column: string, values: readonly string[]): Narrowed; gte(column: string, value: string): Narrowed }

/** PostgREST's "function not found": the permits' read is not on the database. */
function missingFunction(error: { message?: string; code?: string } | null): boolean {
  return error != null && (error.code === 'PGRST202' || /could not find the function/i.test(error.message ?? ''))
}

/**
 * Every permit answered in the last `days`, each with the context it is read in: our history with its
 * name, the builder's mark, and the day of its answer as its today, so its age is the age it had then.
 * Null before the permits' read is on the database.
 */
export async function loadSheetAnswers(todayYmd: string, days = LESSON_DAYS): Promise<SheetAnswer[] | null> {
  const since = new Date(startOfYmdInAppTzMs(ymdAddDays(todayYmd, -days))).toISOString()
  const office = await resolveOfficeAnchor().catch(() => null)
  const doing = 'read the answered permits'
  const out: SheetAnswer[] = []
  for (const city of RESEARCH_CITIES) {
    let rows: ResearchPermitRow[]
    try {
      rows = await fetchAllRows<ResearchPermitRow>(
        (from, to) => (supabase.rpc('research_permits_v4' as never, { p_city: city, p_since: '2000-01-01', p_residential: false } as never) as unknown as Narrowed).in('verdict', ANSWERS).gte('verdict_at', since).range(from, to),
        doing,
      )
    } catch (e) {
      if (missingFunction(e as { message?: string; code?: string })) return null
      throw new Error(`Could not ${doing}: ${formatErrorMessage(e)}`)
    }
    if (rows.length === 0) continue
    // Our history with the names, as the skim reads it. Without it an answer is still read.
    const keys = [...new Set(rows.flatMap((r) => contactKeys(r.contact)))].sort()
    const history: Map<string, ContactHistory> = keys.length > 0 ? await loadContactHistory(keys).catch(() => new Map<string, ContactHistory>()) : new Map<string, ContactHistory>()
    const shared = { office, history, scoreMiles: scoresMiles(city, office), ...skimBuilderContext(rows) }
    for (const row of rows) {
      const standing = standingAnswer(row)
      if (!standing) continue
      const ctx = { ...shared, todayYmd: row.verdict_at ? calendarYmdInAppTzFromIso(row.verdict_at) : todayYmd }
      out.push({ card: skimScore(row, ctx), ctx, ...standing })
    }
  }
  return out
}
