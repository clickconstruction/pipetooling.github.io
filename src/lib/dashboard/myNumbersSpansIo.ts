import { supabase } from '../supabase'
import { fetchAllRows } from '../supabasePaging'
import { checkSupabaseError, withSupabaseRetry } from '../../utils/errorHandling'
import { denverCalendarDayKey, getDefaultWeekRange, todayYmdInAppTz, ymdAddDays } from '../../utils/dateUtils'
import type { UserRole } from '../../types/userRole'
import { APP_SETTINGS_KEY_ASSISTANT_HOURS_WINDOW_WEEKS, parseAssistantHoursWindowWeeks } from '../appSettingsKeys'
import { partitionBidsByScope } from '../bidBoardScope'
import { defaultBidsTradeId, seatTradesForRole, tradesForSeat } from '../bids/bidsDefaultTrade'
import { pulseLast4StartYmd, type PulseStatBid } from '../bids/estimatingPulse'
import { HEADLINE_AVERAGE_WEEKS, buildHeadline, headlineAverages } from '../bridge/headline'
import { withLeftOutJobIds } from '../bridge/leftOut'
import { loadLeftOut, loadLeftOutJobIds } from '../bridge/leftOutIo'
import { loadVectorPeopleAndWages } from '../bridge/loadBridgeVectors'
import { loadVectorDaysInputs } from '../bridge/loadVectorDays'
import { buildVectorGrid, vectorRangeFor } from '../bridge/vectorDays'
import { canSeeGcMoney } from '../gc/access'
import { boardLayers } from '../gc/boardLayers'
import { boardStateFromRows } from '../gc/boardRows'
import { loadGcChangeOrdersOffice } from '../gc/changeOrderOfficeIo'
import { loadGcBoardRows, loadGcProjects } from '../gc/gcIo'
import { doneAsPlannedIn, milestonesMadeIn, quarterBefore, quarterOf } from '../gc/schedule/quarterMeasures'
import { loadSchedule } from '../gc/scheduleIo'
import type { GcProject } from '../gc/types'
import { loadZzTestJobIds } from '../jobs/zzTestJobRows'
import { readOverheadOfficeJobLedgerId } from '../overheadOfficeJobRead'
import { defaultAvailabilityIo } from '../people/availabilityIo'
import { fetchUtilizationBoard } from '../people/fetchUtilizationBoard'
import { lastFullWeeks } from '../people/utilization'
import type { MyNumberReading } from './myNumbersRead'
import { BIDS_SENT_BEFORE_DAYS, bidsSentReading, bidsSentStretches, crewInUseReading, doneAsPlannedReading, fieldContributionReading, milestonesMadeReading } from './myNumbersSpans'

/**
 * My numbers (punch list #506), the reads of the readings set against an earlier span. Each makes the read its page
 * makes, through that page's own loaders and kernels, and for no more weeks than the reading needs. A refusal or a
 * lost signal throws with its reason, and the tile says it.
 */

// ---------- Bids sent: the Bid Board, as it opens ----------

type BidRow = PulseStatBid & { id: string; estimator_id: string | null; created_by: string | null }

/**
 * The bids the Bid Board lands on, back to the first day the tile counts: people's bids, never a robot's, in the trade
 * the page opens on (`bidsDefaultTrade.ts`), less a bid taken into another bid's package. The page reads every bid of
 * the trade. The tile reads the same rows from the earlier stretch's first day on.
 */
export async function readBidsSent(input: { userId: string; role: UserRole | null | undefined }): Promise<MyNumberReading> {
  const [me, trades, twins] = await Promise.all([
    supabase.from('users').select('estimator_service_type_ids, primary_service_type_ids, superintendent_service_type_ids').eq('id', input.userId).maybeSingle(),
    supabase.from('service_types').select('id, name').eq('billing_only', false).order('sequence_order', { ascending: true }),
    // A failed read of the robots leaves every bid a person's, as on the page.
    supabase.from('users').select('id').eq('is_digital_twin', true),
  ])
  checkSupabaseError(me, 'read your trades')
  checkSupabaseError(trades, 'read the trades')
  const offered = tradesForSeat((trades.data ?? []) as Array<{ id: string; name: string }>, seatTradesForRole(input.role, me.data))
  const tradeId = defaultBidsTradeId(offered)
  const twinIds = new Set(((twins.data ?? []) as Array<{ id: string }>).map((r) => r.id))

  const currentWeekStart = getDefaultWeekRange().start
  const todayYmd = todayYmdInAppTz()
  const from = ymdAddDays(pulseLast4StartYmd(currentWeekStart), -BIDS_SENT_BEFORE_DAYS)
  const rows = await fetchAllRows(
    async (lo, hi) => ({
      data: (await withSupabaseRetry(async () => {
        let q = supabase.from('bids').select('id, bid_date_sent, bid_value, outcome, estimator_id, created_by').is('adopted_into_bid_id', null).gte('bid_date_sent', from)
        if (tradeId) q = q.eq('service_type_id', tradeId)
        return q.order('id').range(lo, hi)
      }, 'read the bids sent')) as BidRow[] | null,
      error: null,
    }),
    'read the bids sent',
  )
  return bidsSentReading(bidsSentStretches(partitionBidsByScope(rows, twinIds).people, currentWeekStart, todayYmd))
}

// ---------- Crew in use: People → Utilization ----------

/** The week under way, the last full week and the one before it. */
const CREW_IN_USE_WEEKS = 3

/** Utilization's board over three pay weeks, capped for an assistant by the Hours window as the tab caps it. */
export async function readCrewInUse(input: { role: UserRole | null | undefined }): Promise<MyNumberReading> {
  let weeks = CREW_IN_USE_WEEKS
  if (input.role === 'assistant') {
    const setting = await supabase.from('app_settings').select('value_num').eq('key', APP_SETTINGS_KEY_ASSISTANT_HOURS_WINDOW_WEEKS).maybeSingle()
    checkSupabaseError(setting, 'read the hours window')
    const cap = parseAssistantHoursWindowWeeks((setting.data as { value_num?: number | null } | null)?.value_num ?? null)
    if (cap > 0) weeks = Math.min(weeks, cap)
  }
  const { board } = await fetchUtilizationBoard(defaultAvailabilityIo(), { weeks })
  return crewInUseReading(lastFullWeeks(board.team))
}

// ---------- Field contribution: the Bridge's headline ----------

/**
 * *Field contribution*, from the Bridge's headline averages: the Weeks grid on recorded and on approved time, as the page builds it, read over
 * nine weeks so four closed weeks stand before the last four. The grid's range already holds them. The jobs the
 * Bridge leaves out and, for a viewer who hides them, the ZZ test jobs are left out here too.
 */
export async function readFieldContribution(input: { userId: string; hideZzTestJobs: boolean }): Promise<MyNumberReading> {
  const todayYmd = denverCalendarDayKey(Date.now())
  const range = vectorRangeFor('weeks', todayYmd)
  // A list that cannot be read leaves nothing out, as on the page.
  const rules = await loadLeftOut(supabase).then(
    (read) => read.rules,
    () => [],
  )
  const [officeJobLedgerId, leftOutJobIds, zz, who] = await Promise.all([
    readOverheadOfficeJobLedgerId(supabase),
    loadLeftOutJobIds(supabase, rules).catch(() => new Set<string>()),
    input.hideZzTestJobs ? loadZzTestJobIds(input.userId) : Promise.resolve(null),
    loadVectorPeopleAndWages(supabase),
  ])
  const weeks = await loadVectorDaysInputs(supabase, { start: range.start, end: range.end, todayYmd, officeJobLedgerId, zzTestJobIds: withLeftOutJobIds(zz, leftOutJobIds) })
  const common = { zoom: 'weeks' as const, anchorYmd: range.end, todayYmd, people: who.people, wages: who.wages, sessions: weeks.sessions, ratePerHourByJob: weeks.ratePerHourByJob, assumedHalfJobs: weeks.assumedHalfJobs, jobLabels: weeks.jobLabels }
  const headline = buildHeadline({ recorded: buildVectorGrid({ ...common, mode: 'recorded' }), approved: buildVectorGrid({ ...common, ratePerHourByJob: weeks.approvedRatePerHourByJob ?? common.ratePerHourByJob, mode: 'approved' }), weeks: 2 * HEADLINE_AVERAGE_WEEKS + 1 })
  return fieldContributionReading(headlineAverages(headline.weeks))
}

// ---------- Milestones made, Done as planned: GC projects ----------

/**
 * The schedule's two measures over this quarter and last, summed over every project buying out or being built: the
 * board, each of those projects' schedules and the signed change orders that move a contract's end, laid over it as
 * the Board's rings lay them (`boardLayers`). One read feeds both tiles.
 */
export async function readBuildingQuarters(input: { role: UserRole | null | undefined }): Promise<{ 'milestones-made': MyNumberReading; 'done-as-planned': MyNumberReading }> {
  const none = { hit: 0, done: 0, of: 0 }
  const projects = await loadGcProjects()
  if (projects.length === 0) return { 'milestones-made': milestonesMadeReading(none, none), 'done-as-planned': doneAsPlannedReading(none, none) }
  const board = boardStateFromRows(await loadGcBoardRows(projects, todayYmdInAppTz(), { money: canSeeGcMoney(input.role) }))
  const scheduled = board.projects.filter((p) => p.stage === 'buyout' || p.stage === 'building')
  const building = scheduled.filter((p) => p.stage === 'building').map((p) => p.id)
  const [schedules, changeOrders] = await Promise.all([
    Promise.all(scheduled.map(async (p) => [p.id, (await loadSchedule(board, p.id))?.project.schedule ?? null] as const)).then((pairs) => new Map<string, GcProject['schedule'] | null>(pairs)),
    building.length ? loadGcChangeOrdersOffice(building) : Promise.resolve([]),
  ])
  const state = boardLayers(board, { schedules, changeOrders })
  const read = state.projects.filter((p) => p.stage === 'buyout' || p.stage === 'building')
  const thisQuarter = quarterOf(state.today)
  const lastQuarter = quarterBefore(thisQuarter)
  return {
    'milestones-made': milestonesMadeReading(milestonesMadeIn(state, read, thisQuarter), milestonesMadeIn(state, read, lastQuarter)),
    'done-as-planned': doneAsPlannedReading(doneAsPlannedIn(state, read, thisQuarter), doneAsPlannedIn(state, read, lastQuarter)),
  }
}
