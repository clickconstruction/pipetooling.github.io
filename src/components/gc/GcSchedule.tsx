/**
 * GC mode, the real build, the schedule's PR 7b: one job's schedule on real data (the plan is
 * to-dos/gc-mode/mockups/schedule-pr7.md on branch spike/gc-mode). It reads the schedule's own rows
 * over the board's job (`loadSchedule`) and draws what the prototype's Schedule tab draws: the
 * measures, the chart with its links, spare days and holds, the list on a phone, Print or PDF,
 * Export, and the bar pressed (`GcScheduleBar`). Its presses are Draw a first draft, closed while we
 * bid and on a lost job, and for those who may move a bar, a move through Why it moved with Undo and
 * Redo (PR 8a), and the bar's form and a part's own move (PR 8b). Grouped by company on a job being
 * built, the chart draws who to call, with Call (`GcCallList`, 7c-ii). Since PR 9a, the same people
 * record an inspection passed or failed, put the job's own work on the chart and keep the dates to
 * meet (`GcScheduleCards`). Since PR 9b, they keep what the work waits on and a new baseline
 * (`GcScheduleCards`), where each bar's work is (`GcPlaces`), and a line in parts (`GcSplitBars`). Since PR 9d, the
 * window reads the job's submittals and RFIs first, so they hold bars as they hold a start, and the same people walk the
 * week (`GcScheduleWalk`), see a trade not ready in the bar's form (`GcNotReady`), and, a dev while Building is built
 * (`canPull`), pull work in when it finished early (`GcPullEarlier`) and get days back on a late job (`GcRecovery`).
 * Since PR 11, the same people try moves on their own what-if copy (`GcWhatIf`, G-81) through the copy's own presses,
 * never the real move save, and keep them as real moves or throw the copy away. Since PR 13b, with `canTell`, they tell
 * the trades their new dates (`GcTellTrades`, through `gc-trade-email`), and the record of moves says who was told and
 * what they answered. Since PR 12a, the first draft can start from a template (`GcTemplatePick`, G-44), and a job being
 * built saves its schedule as one, with every template renamed or set aside there (`GcTemplatesCard`). Since PR 12b, a job
 * still bidding shows its rough schedule (`GcRoughSchedule`, G-45) in place of the first draft, drawn and redrawn there,
 * and a rough whose weeks were not kept when our bid went in is kept with **Keep the weeks as sent**. Since PR 12c, a
 * schedule the customer or the architect handed us makes the first one, or replaces one drawn before Start
 * (`GcScheduleImport`, G-137), and a job being built takes only their dates to meet (`GcTheirDatesDoor`, G-145). Since
 * PR 14c, on a job being built, the same people answer a trade that says it will be late (`GcLateNotices`, G-117) and
 * check the trades' look-ahead marks, our crew's own and the inspections due (`GcVerifyCard`), on the real schedule only.
 * Since PR 15a, on a job being built, the same people send the customer their schedule as a dated letter
 * (`GcScheduleLetter`, G-94), through `gc-customer-email`, with a test copy to themselves first. Since the Board's B2b-viii-a,
 * with `followUp`, the call list's Follow up and Work the list open the Follow up sheet (`GcFollowUpSheet`).
 * The window frames it (`GcScheduleWindow`); a project page mounts it unchanged the day the doors
 * bring one.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { GC_COMPANY } from '../../lib/gc/company'
import { barCaller, callList, callListFollowPeople, callSheetId } from '../../lib/gc/schedule/callList'
import type { FollowUpWriters } from '../../lib/gc/followUpWrites'
import type { ProjectPerson } from '../../lib/gc/projectPeople'
import { changeOrderTails } from '../../lib/gc/schedule/changeOrderDays'
import { chartHolds } from '../../lib/gc/schedule/chartHolds'
import { crewCountsNow } from '../../lib/gc/schedule/crewCounts'
import { customerDoneWords, customerSchedulePicture, customerStanding } from '../../lib/gc/schedule/customerSchedule'
import { lostDaysByLine } from '../../lib/gc/schedule/daysLost'
import { lateFinish } from '../../lib/gc/lateFinish'
import { draftTimeExtension } from '../../lib/gc/gcIo'
import type { TimeExtensionAsk } from '../../lib/gc/timeExtension'
import { planBillingShift, shiftWords } from '../../lib/gc/billingForecast'
import { scheduleMoneyState, type ScheduleMoney } from '../../lib/gc/scheduleMoney'
import type { MovePlan } from '../../lib/gc/schedule/moves'
import { finishOutlook } from '../../lib/gc/schedule/finishOutlook'
import { ganttBars } from '../../lib/gc/schedule/gantt'
import type { GanttPrintJob } from '../../lib/gc/schedule/ganttPrint'
import { lateNoticeTails } from '../../lib/gc/schedule/lateNotices'
import { logChartGaps, logChartNotes } from '../../lib/gc/schedule/logVsChart'
import { uninsuredNotes } from '../../lib/gc/schedule/notReady'
import { peopleOnSite } from '../../lib/gc/schedule/peopleOnSite'
import { crowdedWeeks } from '../../lib/gc/schedule/places'
import { firstDraftAgainstBid, roughFirstDraftWords } from '../../lib/gc/schedule/rough'
import type { ScheduleRead } from '../../lib/gc/schedule/rows'
import { planMove } from '../../lib/gc/schedule/moves'
import { planPull } from '../../lib/gc/schedule/pullEarlier'
import { recoveryOffers } from '../../lib/gc/schedule/recovery'
import { savedMoveId } from '../../lib/gc/schedule/savedMove'
import { partMoveOf } from '../../lib/gc/schedule/splitBars'
import { scheduleMeasures } from '../../lib/gc/schedule/schedule'
import { draftRefusal, draftStart, ownWorkOffWords, redoWords, templateDraftPress, undoWords } from '../../lib/gc/schedule/scheduleWindow'
import type { PlaceChange } from '../../lib/gc/schedule/places'
import type { ActivityPart, InspectionFailure, LookAheadMark, ProjectSchedule, RoughSchedule, ScheduleActivity, ScheduleMilestone, ScheduleMove, ScheduleTemplate, ScheduleWait, ScheduleWalk } from '../../lib/gc/schedule/types'
import type { WaitStep } from '../../lib/gc/schedule/writes'
import { drawnFromWords, templatesOffered } from '../../lib/gc/schedule/templates'
import { whatIfCopy, whatIfGhosts, whatIfProject } from '../../lib/gc/schedule/whatIf'
import { moveAnswerWords } from '../../lib/gc/schedule/tellTrades'
import { toldThenUndone } from '../../lib/gc/schedule/tellWindow'
import { tellWords, tradesToTell, type ChangesRead, type TradeTell } from '../../lib/gc/tellChanges'
import { loadChangesToTell, tellTheTrades, type TellTheTrades } from '../../lib/gc/tellTradesIo'
import type { CustomerEmailAnswer } from '../../lib/gc/customerEmail'
import type { ScheduleLetter } from '../../lib/gc/schedule/customerScheduleSend'
import { sendScheduleLetter } from '../../lib/gc/scheduleLetterIo'
import { copyRedone, copyUndone, tryInCopy, whatIfKeepWords } from '../../lib/gc/schedule/whatIfWindow'
import { scheduleChangedRefusal, type ScheduleChange } from '../../lib/gc/schedule/versionRefusal'
import { waitRows } from '../../lib/gc/schedule/waits'
import {
  addScheduleActivity,
  addScheduleWait,
  crewMarkLookAhead,
  drawSchedule,
  failScheduleInspection,
  joinScheduleBar,
  keepScheduleWhatIf,
  loadScheduleWithHolds,
  passScheduleInspection,
  pushBackLateNotice,
  recordScheduleWalk,
  redoScheduleMove,
  removeScheduleActivity,
  removeScheduleMilestone,
  removeScheduleWait,
  keepRoughLater,
  takeTheirDates,
  renameScheduleTemplate,
  saveScheduleMove,
  saveScheduleTemplate,
  setAsideScheduleTemplate,
  setRoughSchedule,
  setActualDates,
  setOwnWorkDone,
  setScheduleBaseline,
  setScheduleMilestone,
  setSchedulePlaces,
  setScheduleWaitStep,
  splitScheduleBar,
  startWhatIf,
  throwAwayWhatIf,
  tryInWhatIf,
  undoScheduleMove,
  verifyLookAhead,
  type SchedulePress,
  type ScheduleReads,
  loadScheduleMoney,
} from '../../lib/gc/scheduleIo'
import type { GcProject, GcState } from '../../lib/gc/types'
import { formatErrorMessage } from '../../utils/errorHandling'
import { GcGantt } from './GcGantt'
import { GcActivityEditor } from './GcActivityEditor'
import { GcBarCaller, GcCallList } from './GcCallList'
import { GcFollowUpSheet, type FollowUpFromCompany } from './GcFollowUpSheet'
import { GcPlaceLine, GcPlacesCard } from './GcPlaces'
import { GcAddOwnWork, GcBaseline, GcInspectionCheck, GcMilestones, GcOwnWorkButtons, GcWaits } from './GcScheduleCards'
import { GcPartsCard } from './GcSplitBars'
import { GcTemplatePick, GcTemplatesCard } from './GcScheduleTemplates'
import { GcScheduleLetter } from './GcScheduleLetter'
import { GcRoughKeep, GcRoughSchedule } from './GcRoughSchedule'
import { GcScheduleImport } from './GcScheduleImport'
import { GcTheirDatesDoor, type TakeTheirDates } from './GcTheirDates'
import { importRefusal } from '../../lib/gc/schedule/import'
import { GcNotReady } from './GcNotReady'
import { GcPullBox, GcPullLine, GcPullWindow, type ScheduleSave } from './GcPullEarlier'
import { GcDaysBack, GcRecoveryWindow } from './GcRecovery'
import { GcScheduleWalk, GcWalkLine } from './GcScheduleWalk'
import { GcScheduleBar } from './GcScheduleBar'
import { GcMoveExplain, GcMoveHistory, type PendingMove } from './GcScheduleMoves'
import { GcLateNotices } from './GcLateNotices'
import { GcVerifyCard } from './GcVerifyCard'
import { LookAhead, Measures, ScheduleWhy, finishSentence } from './GcScheduleMeasures'
import { likelyFinishFor, type LikelyReads } from '../../lib/gc/schedule/likelyFinishReads'
import { GcWhatIfButton, GcWhatIfKeep, GcWhatIfKept, GcWhatIfLine } from './GcWhatIf'
import { GcTellTrades } from './GcTellTrades'
import { Btn, Card, input } from './gcUi'

/** No reads past the board's (the default): the schedule's own rows, its submittals and RFIs. */
const NO_READS: ScheduleReads = {}

/**
 * The board's state (`boardStateFromRows`), the job to read, who prints and moves (the paper's foot, the move's name),
 * and whether this person may move a bar (the schedule's team since its PR 10). `canPull`: whether they may also pull work
 * in and get days back (G-37, G-82), which read Building's submittals and RFIs, so a dev's until Building's door.
 */
/** The Follow up sheet's log on the schedule (the Board's B2b-viii-a): the page's presses, and who signs the draft. */
export interface ScheduleFollowUp {
  writes: FollowUpWriters
  /** The email from Click (B2b-viii-b), for whoever may send a trade email. Unset: From me only. */
  fromCompany?: FollowUpFromCompany
  me: string | null
  /** After a send or a call is logged: the page reads the board again. */
  onLogged?: () => void | Promise<void>
}

export function GcSchedule({
  state,
  projectId,
  by,
  canMove = false,
  canPull = false,
  canTell = false,
  onTold,
  reads = NO_READS,
  followUp,
  likelyReads,
}: {
  state: GcState
  projectId: string
  by: string
  canMove?: boolean
  canPull?: boolean
  /** Tell the trades (PR 13b): with `canMove`, for whoever may send a trade email. */
  canTell?: boolean
  /** After a tell (punch list #494, PR 5b): the page reads again who was told of a change order and an RFI. */
  onTold?: () => void
  /** What this reader may read over the schedule (PR 16): the page memoizes it, since a new one reads again. */
  reads?: ScheduleReads
  /** The Follow up sheet's log (the Board's B2b-viii-a), the page's: the call list's Follow up and Work the list. Unset: Call only dials. */
  followUp?: ScheduleFollowUp
  /** What the page read for a likely finish (punch list #505): the newest My finish date and the trades' record, the card's own. */
  likelyReads?: Pick<LikelyReads, 'said' | 'record'>
}) {
  const [read, setRead] = useState<ScheduleRead | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'gone' | 'failed'>('loading')
  const [problem, setProblem] = useState<string | null>(null)
  // Why the work the change orders hold is not on the chart (punch list #507): a soft read, said over the chart.
  const [holdsProblem, setHoldsProblem] = useState<string | null>(null)
  // Try again, and a draw someone else beat, read the schedule again.
  const [reloads, setReloads] = useState(0)
  const [drawing, setDrawing] = useState(false)
  const [drawProblem, setDrawProblem] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setStatus('loading')
    setProblem(null)
    loadScheduleWithHolds(state, projectId, reads)
      .then((r) => {
        if (!live) return
        setRead(r)
        setHoldsProblem(r?.changeOrderHoldsProblem ?? null)
        setStatus(r ? 'ready' : 'gone')
      })
      .catch((e) => {
        if (!live) return
        setProblem(formatErrorMessage(e, 'The schedule did not load.'))
        setStatus('failed')
      })
    return () => {
      live = false
    }
  }, [state, projectId, reads, reloads])

  /**
   * The first draft (call 2): the kernel's draft on the board's job, sent with no version and the log's words. From a
   * template since PR 12a (`templateDraftPress`): its lines, and its name kept on the schedule.
   */
  const draw = useCallback(
    async (project: GcProject, start: string, templateId: string | null) => {
      // The read's state carries the job's submittals and RFIs, so the drawn schedule keeps their holds, and the templates.
      const st = read?.state ?? state
      const pressed = templateDraftPress(st, project, start, templateId)
      setDrawProblem(null)
      if ('problem' in pressed) {
        setDrawProblem(pressed.problem)
        return
      }
      setDrawing(true)
      try {
        const next = await drawSchedule(st, projectId, { version: null, words: pressed.words }, pressed.schedule)
        if (next) setRead(next)
      } catch (e) {
        setDrawProblem(formatErrorMessage(e, 'The first draft did not save.'))
        // Someone drew it first: read it again, so the window shows theirs under the refusal.
        if (scheduleChangedRefusal(e)) setReloads((n) => n + 1)
      } finally {
        setDrawing(false)
      }
    },
    [state, read, projectId],
  )

  /**
   * A schedule they handed us (G-137, PR 12c): through `gc_schedule_draft`, the first one with no version, one in place of
   * a draft before Start against the version read. It throws the database's refusal, which the window shows.
   */
  const bringIn = useCallback(
    async (schedule: ProjectSchedule, words: string, replacing: boolean) => {
      const st = read?.state ?? state
      const next = await drawSchedule(st, projectId, { version: replacing ? (read?.version ?? null) : null, words }, schedule)
      if (next) setRead(next)
    },
    [read, state, projectId],
  )
  /**
   * A move with why (PR 8a): the kernel's record and the bars it leaves, against the version this window read.
   * It throws the database's refusal, which the move's window shows. `read.state` carries the bars the move
   * was worked out from, which the io measures the answer against. It answers the saved move's id, found in the read
   * after it (`savedMoveId`, PR 9d), for the walk's record.
   */
  const saveMove = useCallback(
    async (move: ScheduleMove, activities: ScheduleActivity[], words: string): Promise<string | null> => {
      if (!read || read.version === null) throw new Error('Nothing is drawn yet.')
      const next = await saveScheduleMove(read.state, projectId, { version: read.version, words }, move, activities)
      if (next) setRead(next)
      return savedMoveId(read.project.schedule, next?.project.schedule, move)
    },
    [read, projectId],
  )
  /** The real days a bar ran (G-55, PR 8b): a record, so no version. A refusal comes back in words for the form. */
  const keepActual = useCallback(
    async (lineId: string, actualStart: string | null, actualFinish: string | null) => {
      if (!read) return
      try {
        const next = await setActualDates(read.state, projectId, lineId, { actualStart, actualFinish })
        if (next) setRead(next)
      } catch (e) {
        throw new Error(formatErrorMessage(e, 'The real days did not save.'))
      }
    },
    [read, projectId],
  )
  /**
   * A plan write of 9a's (the job's own work put on or taken off, a failed inspection): against the version this window
   * read, with its line in the log. It throws the database's refusal, which the card shows. `read.state` carries the
   * bars the press was worked out from.
   */
  const planWrite = useCallback(
    async (write: (st: GcState, press: SchedulePress) => Promise<ScheduleRead | null>, words: string) => {
      if (!read || read.version === null) throw new Error('Nothing is drawn yet.')
      const next = await write(read.state, { version: read.version, words })
      if (next) setRead(next)
    },
    [read],
  )
  /** A record of 9a's (an inspection passed, the work done, a date to meet): no version, so two people never collide. */
  const record = useCallback(
    async (write: (st: GcState) => Promise<ScheduleRead | null>) => {
      if (!read) return
      const next = await write(read.state)
      if (next) setRead(next)
    },
    [read],
  )
  // Undo and Redo (G-40): replayed on the server from the move's own record, against the version read.
  // The money team's own lines (16c): the bills, the full change orders and the trades' money, read once per open beside
  // the schedule. A failed read leaves the chart whole with today's words.
  const moneyOn = reads.money === true
  const packageKey = state.projects.find((p) => p.id === projectId)?.packages.map((k) => k.id).join(',') ?? ''
  const [money, setMoney] = useState<ScheduleMoney | null>(null)
  useEffect(() => {
    if (!moneyOn) return
    let live = true
    loadScheduleMoney(projectId, packageKey ? packageKey.split(',') : [])
      .then((m) => {
        if (live) setMoney(m)
      })
      .catch(() => {
        if (live) setMoney(null)
      })
    return () => {
      live = false
    }
  }, [moneyOn, projectId, packageKey])

  // Tell the trades' two changes (punch list #494, PR 5b): who was told of which signed change order and answered RFI,
  // and the change orders whole, read beside the schedule and again after a tell. A failed read leaves the dates' tell
  // whole, and the window says why the changes are not in it.
  const tellOn = canMove && canTell
  const [tellChanges, setTellChanges] = useState<{ read: ChangesRead | null; problem: string | null }>({ read: null, problem: null })
  useEffect(() => {
    if (!tellOn) return
    let live = true
    loadChangesToTell(projectId, packageKey ? packageKey.split(',') : [])
      .then((r) => {
        if (live) setTellChanges({ read: r, problem: null })
      })
      .catch((e) => {
        if (live) setTellChanges({ read: null, problem: formatErrorMessage(e, 'The changes did not load.') })
      })
    return () => {
      live = false
    }
  }, [tellOn, projectId, packageKey, reloads])

  // Ask for the days (G-141, the schedule's PR 16b-ii): the money team's press drafts the time extension on Bill the
  // customer, then reads again, so the asked moves leave the ask.
  const [asking, setAsking] = useState(false)
  const [askSaid, setAskSaid] = useState<string | null>(null)
  const askForDays = useCallback(
    async (ask: TimeExtensionAsk) => {
      if (asking) return
      setAsking(true)
      setAskSaid(null)
      try {
        await draftTimeExtension(projectId, ask)
        setAskSaid(`A change order for ${ask.days} ${ask.days === 1 ? 'day' : 'days'} is drafted on Bill the customer. Nothing went to the customer.`)
        setReloads((n) => n + 1)
      } catch (e) {
        setAskSaid(formatErrorMessage(e, 'The change order was not drafted.'))
      } finally {
        setAsking(false)
      }
    },
    [asking, projectId],
  )
  const [replaying, setReplaying] = useState(false)
  const [replayRefused, setReplayRefused] = useState<ScheduleChange[] | null>(null)
  const [replayProblem, setReplayProblem] = useState<string | null>(null)
  const replay = useCallback(
    async (kind: 'undo' | 'redo', move: ScheduleMove) => {
      if (!read || read.version === null) return
      setReplaying(true)
      setReplayRefused(null)
      setReplayProblem(null)
      try {
        const press = { version: read.version, words: kind === 'undo' ? undoWords(read.project, move, by) : redoWords(read.project, move, by) }
        const next = await (kind === 'undo' ? undoScheduleMove : redoScheduleMove)(read.state, projectId, press, move.id)
        if (next) setRead(next)
      } catch (e) {
        const refusal = scheduleChangedRefusal(e)
        if (refusal) {
          // Someone saved first: say what, and read the schedule again.
          setReplayRefused(refusal.changes)
          setReloads((n) => n + 1)
        } else setReplayProblem(formatErrorMessage(e, kind === 'undo' ? 'The undo did not save.' : 'The redo did not save.'))
      } finally {
        setReplaying(false)
      }
    },
    [read, projectId, by],
  )

  // The what-if copy (G-81, PR 11): its own presses, never the real move save (call 3). Each writes the person's own copy
  // and answers with the schedule read again. A move tried, and Keep, throw for the window that pressed them; the rest
  // say their refusal on the line over the chart.
  const [shown, setShown] = useState(false)
  const [copyBusy, setCopyBusy] = useState(false)
  const [copyProblem, setCopyProblem] = useState<string | null>(null)
  const copyWrite = useCallback(
    async (write: (st: GcState) => Promise<ScheduleRead | null>, failed: string): Promise<boolean> => {
      if (!read) return false
      setCopyBusy(true)
      setCopyProblem(null)
      try {
        const next = await write(read.state)
        if (next) setRead(next)
        return true
      } catch (e) {
        setCopyProblem(formatErrorMessage(e, failed))
        return false
      } finally {
        setCopyBusy(false)
      }
    },
    [read],
  )
  const copy = useMemo<CopyPresses | null>(() => {
    if (!read || read.version === null) return null
    const { state: st, project, version } = read
    return {
      start: () => {
        const made = whatIfCopy(project, by, st.today)
        if (made) void copyWrite((s) => startWhatIf(s, projectId, version, made), 'The copy was not made.').then((ok) => ok && setShown(true))
      },
      save: async (move, activities) => {
        const tried = tryInCopy(project, move, activities)
        if (!tried) throw new Error('There is no what-if open.')
        const next = await tryInWhatIf(st, projectId, tried)
        if (next) setRead(next)
        return null
      },
      undo: (move) => {
        const back = copyUndone(project, move.id, by, st.today)
        if (back) void copyWrite((s) => tryInWhatIf(s, projectId, back), 'The undo did not save.')
      },
      redo: (move) => {
        const forward = copyRedone(project, move.id)
        if (forward) void copyWrite((s) => tryInWhatIf(s, projectId, forward), 'The redo did not save.')
      },
      throwAway: () => void copyWrite((s) => throwAwayWhatIf(s, projectId), 'The copy was not thrown away.').then((ok) => ok && setShown(false)),
      keep: async (kept) => {
        const next = await keepScheduleWhatIf(st, projectId, { version, words: whatIfKeepWords(project, kept.kept, by) }, kept)
        if (next) setRead(next)
        setShown(false)
      },
      reload: () => setReloads((n) => n + 1),
      busy: copyBusy,
      problem: copyProblem,
    }
  }, [read, by, projectId, copyWrite, copyBusy, copyProblem])

  // What it last read stays on screen while it reads again.
  if (read)
    return (
      <ScheduleView
        read={read}
        by={by}
        likelyReads={likelyReads ?? null}
        drawing={drawing}
        drawProblem={drawProblem}
        onDraw={(start, templateId) => void draw(read.project, start, templateId)}
        onBringIn={bringIn}
        moves={
          canMove
            ? {
                save: saveMove,
                actual: keepActual,
                reload: () => setReloads((n) => n + 1),
                undo: (move) => void replay('undo', move),
                redo: (move) => void replay('redo', move),
                busy: replaying,
                refused: replayRefused,
                problem: replayProblem,
                addOwn: (activities, words) => planWrite((st, press) => addScheduleActivity(st, projectId, press, activities), words),
                removeOwn: (lineId, words) => planWrite((st, press) => removeScheduleActivity(st, projectId, press, lineId), words),
                ownDone: (lineId, on) => record((st) => setOwnWorkDone(st, projectId, lineId, on)),
                pass: (lineId) => record((st) => passScheduleInspection(st, projectId, lineId)),
                fail: (lineId, failure, activities, words) => planWrite((st, press) => failScheduleInspection(st, projectId, press, lineId, failure, activities), words),
                milestone: (m) => record((st) => setScheduleMilestone(st, projectId, m)),
                removeMilestone: (id) => record((st) => removeScheduleMilestone(st, projectId, id)),
                addWait: (wait) => record((st) => addScheduleWait(st, projectId, wait)),
                waitStep: (waitId, step, on, note) => record((st) => setScheduleWaitStep(st, projectId, waitId, step, on, note)),
                removeWait: (waitId) => record((st) => removeScheduleWait(st, projectId, waitId)),
                places: (changes) => record((st) => setSchedulePlaces(st, projectId, changes)),
                split: (lineId, parts, words) => planWrite((st, press) => splitScheduleBar(st, projectId, press, lineId, parts), words),
                join: (lineId, words) => planWrite((st, press) => joinScheduleBar(st, projectId, press, lineId), words),
                baseline: (name, why, words) => planWrite((st, press) => setScheduleBaseline(st, projectId, press, name, why), words),
                walk: (w) => record((st) => recordScheduleWalk(st, projectId, w)),
                saveTemplate: (name) => record((st) => saveScheduleTemplate(st, projectId, name)),
                renameTemplate: (templateId, name) => record((st) => renameScheduleTemplate(st, projectId, templateId, name)),
                setAsideTemplate: (templateId, aside) => record((st) => setAsideScheduleTemplate(st, projectId, templateId, aside)),
                drawRough: (rough) => record((st) => setRoughSchedule(st, projectId, rough)),
                keepRough: (kept) => record((st) => keepRoughLater(st, projectId, kept)),
                theirDates: (dates, milestones) => record((st) => takeTheirDates(st, projectId, dates, milestones)),
                pushBack: (noticeId, note) => record((st) => pushBackLateNotice(st, projectId, noticeId, note)),
                verify: (mark) => record((st) => verifyLookAhead(st, projectId, mark)),
                crewMark: (mark) => record((st) => crewMarkLookAhead(st, projectId, mark)),
                sendLetter: async (letter, test) => {
                  if (!read) throw new Error('The schedule is not read yet.')
                  try {
                    return await sendScheduleLetter(read.state, projectId, letter, test)
                  } finally {
                    setReloads((n) => n + 1)
                  }
                },
              }
            : null
        }
        canPull={canMove && canPull}
        ask={reads.money && canMove ? { onAsk: (ask) => void askForDays(ask), said: askSaid } : null}
        money={moneyOn ? money : null}
        copy={canMove ? copy : null}
        shown={shown}
        onShow={setShown}
        holdsProblem={holdsProblem}
        tell={
          tellOn
            ? {
                onTell: (companies) =>
                  tellTheTrades(read.state, read.project, companies).finally(() => {
                    setReloads((n) => n + 1)
                    onTold?.()
                  }),
                changes: tellChanges.read,
                changesProblem: tellChanges.problem,
              }
            : null
        }
        followUp={followUp ?? null}
      />
    )
  if (status === 'gone') return <div style={{ fontSize: '0.875rem' }}>That job is not on the board. Reload the board and try again.</div>
  if (status === 'failed')
    return (
      <div role="alert" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.875rem' }}>
        <span style={{ color: 'var(--text-red-700)' }}>{problem}</span>
        <Btn onClick={() => setReloads((n) => n + 1)}>Try again</Btn>
      </div>
    )
  return <div style={{ fontSize: '0.875rem' }}>Loading the schedule…</div>
}

/**
 * What a person who may move a bar presses (PR 8a): a move with why, reading again after a refusal, Undo and Redo. Since
 * 9a, the job's own work, an inspection passed or failed, and the dates to meet; since 9b, waits, places, parts and the
 * baseline.
 */
interface MovePresses {
  /** A move with why: answers the saved move's id when the read after it shows it (PR 9d). */
  save: ScheduleSave
  /** The real days (G-55, PR 8b). */
  actual: (lineId: string, actualStart: string | null, actualFinish: string | null) => Promise<void>
  reload: () => void
  undo: (move: ScheduleMove) => void
  redo: (move: ScheduleMove) => void
  busy: boolean
  refused: ScheduleChange[] | null
  problem: string | null
  /** The job's own work put on the chart (G-38, PR 9a): the bars as it leaves them, a plan write. */
  addOwn: (activities: ScheduleActivity[], words: string) => Promise<void>
  /** The job's own work taken off, a plan write. */
  removeOwn: (lineId: string, words: string) => Promise<void>
  /** The job's own work done that day, or not done after all (null): a record. */
  ownDone: (lineId: string, on: string | null) => Promise<void>
  /** An inspection passed today: a record. */
  pass: (lineId: string) => Promise<void>
  /** An inspection failed: the failure and the bars as it leaves them, a plan write. */
  fail: (lineId: string, failure: InspectionFailure, activities: ScheduleActivity[], words: string) => Promise<void>
  /** A date to meet set, new or changed, or taken off: records. */
  milestone: (m: ScheduleMilestone) => Promise<void>
  removeMilestone: (id: string) => Promise<void>
  /** What the work waits on (G-73 to G-75, PR 9b): added, a step, taken off. Records. */
  addWait: (wait: ScheduleWait) => Promise<void>
  waitStep: (waitId: string, step: WaitStep, on: string, note?: string) => Promise<void>
  removeWait: (waitId: string) => Promise<void>
  /** Where bars' work is (G-83): a record, refused whole. */
  places: (changes: PlaceChange[]) => Promise<void>
  /** A line split into parts, or one bar again (G-39): plan writes. */
  split: (lineId: string, parts: ActivityPart[], words: string) => Promise<void>
  join: (lineId: string, words: string) => Promise<void>
  /** A new baseline (G-41): a plan write. */
  baseline: (name: string, why: string, words: string) => Promise<void>
  /** The week walked (G-52, PR 9d): what was kept, the moves made, what was not looked at. A record. */
  walk: (walk: Pick<ScheduleWalk, 'on' | 'kept' | 'moveIds' | 'skipped' | 'keptEarly'>) => Promise<void>
  /** A job being built saved as a template, a template renamed, set aside or brought back (G-44, PR 12a): records. */
  saveTemplate: (name: string) => Promise<void>
  renameTemplate: (templateId: string, name: string) => Promise<void>
  setAsideTemplate: (templateId: string, aside: boolean) => Promise<void>
  /** The rough while we bid drawn or redrawn, whole (G-45, PR 12b): a record. */
  drawRough: (rough: RoughSchedule) => Promise<void>
  /** A rough's weeks kept later, with the day our bid went (PR 12b, gc 4's note): a record. */
  keepRough: (kept: NonNullable<RoughSchedule['kept']>) => Promise<void>
  /** Their dates to meet from a file (G-145, PR 12c): one record, refused whole. */
  theirDates: TakeTheirDates
  /** The office's words back to a trade that says it will be late (G-117, PR 14c): a record, today. */
  pushBack: (noticeId: string, note: string) => Promise<void>
  /** Our superintendent's check of a trade's look-ahead mark, and our own crew's mark (PR 14c): records. */
  verify: (mark: LookAheadMark) => Promise<void>
  crewMark: (mark: LookAheadMark) => Promise<void>
  /**
   * The customer's letter (G-94, PR 15a): kept as a row, or the row kept and not emailed found again, then emailed through
   * `gc-customer-email`, or a test copy to the sender. A refusal comes back in the answer; the schedule reads again.
   */
  sendLetter: (letter: ScheduleLetter, test: boolean) => Promise<CustomerEmailAnswer>
}

/** The what-if copy's own presses (G-81, PR 11, call 3), apart from `MovePresses`: a move tried is not a move until Keep. */
interface CopyPresses {
  /** The person's own copy, made from the schedule as read, with the version it copied. */
  start: () => void
  /** A move tried on the copy: `ScheduleSave`'s shape, so Why it moved, Pull earlier and Days back take it. Answers null. */
  save: ScheduleSave
  undo: (move: ScheduleMove) => void
  redo: (move: ScheduleMove) => void
  throwAway: () => void
  /** Keep: the kernel's answer, against the version read. Throws the database's refusal for the window. */
  keep: (kept: { schedule: ProjectSchedule; kept: ScheduleMove[] }) => Promise<void>
  reload: () => void
  busy: boolean
  problem: string | null
}

/**
 * The schedule as read: the first draft's card while nothing is drawn, else the measures, the chart, the bar pressed
 * and the record of moves. With `moves`, a bar dragged, pulled at an end or linked, a part dragged, or a change in the
 * bar's form opens Why it moved.
 */
function ScheduleView({
  read,
  by,
  drawing,
  drawProblem,
  onDraw,
  onBringIn,
  moves,
  canPull,
  ask,
  money,
  copy,
  shown,
  onShow,
  holdsProblem,
  tell,
  followUp,
  likelyReads,
}: {
  read: ScheduleRead
  by: string
  drawing: boolean
  drawProblem: string | null
  onDraw: (start: string, templateId: string | null) => void
  /** Make the schedule from one they handed us (G-137, PR 12c): the first, or one in place of a draft before Start. */
  onBringIn: (schedule: ProjectSchedule, words: string, replacing: boolean) => Promise<void>
  moves: MovePresses | null
  /** Pull earlier and Days back too (PR 9d's call 1): only with `moves`. */
  canPull: boolean
  /** Ask for the days (PR 16b-ii): the money team's press and what it last said. Null: the line says who asks. */
  ask: { onAsk: (ask: TimeExtensionAsk) => void; said: string | null } | null
  /** The money team's rows (16c). Null: no dollar on this chart. */
  money: ScheduleMoney | null
  /** The what-if copy's presses (PR 11): only with `moves`. */
  copy: CopyPresses | null
  /** The copy is shown: the window reads it, and its presses go to the copy. */
  shown: boolean
  onShow: (copy: boolean) => void
  /** Why the work the change orders hold did not load (punch list #507). Null: it is on the chart. */
  holdsProblem: string | null
  /** Tell the trades (PR 13b): the press, through the one sender and then the record. Null: no press. */
  tell: { onTell: (companies: TradeTell[]) => Promise<TellTheTrades>; changes?: ChangesRead | null; changesProblem?: string | null } | null
  /** The Follow up sheet's log (B2b-viii-a). Null: Call only dials. */
  followUp: ScheduleFollowUp | null
  /** A likely finish's reads from the page (punch list #505). Null: the job's own record alone. */
  likelyReads: Pick<LikelyReads, 'said' | 'record'> | null
}) {
  const { state, project: realProject } = read
  // The what-if copy (G-81, PR 11, call 6): while it is shown, the window reads the copy, and every move goes to the copy.
  const copyProject = useMemo(() => whatIfProject(realProject), [realProject])
  const inCopy = Boolean(copy && shown && copyProject)
  const project = inCopy && copyProject ? copyProject : realProject
  const building = project.stage === 'building'
  const m = useMemo(() => scheduleMeasures(state, project), [state, project])
  // What holds each bar: RFIs, submittals, waits, a change order not signed (#507), and a trade's papers not in (G-77).
  const holds = useMemo(() => chartHolds(state, project), [state, project])
  // Days a signed change order adds that are not on the dates yet (G-76). Empty until the schedule reads change orders (PR 16).
  const tails = useMemo(() => changeOrderTails(project, state.today), [project, state.today])
  // What the work waits on from outside the trades (G-73 to G-75).
  const waits = useMemo(() => waitRows(state, project), [state, project])
  // Days the daily log says were lost to the weather (G-58), a trade's own late day (G-117), the log against the chart (G-60).
  const lost = useMemo(() => lostDaysByLine(project), [project])
  const lateSaid = useMemo(() => lateNoticeTails(state, project), [state, project])
  const logNotes = useMemo(() => logChartNotes(logChartGaps(state, project, holds)), [state, project, holds])
  // A trade at work with its insurance run out (G-138), and too many trades in one place (G-83).
  const uninsured = useMemo(() => uninsuredNotes(state, project), [state, project])
  const crowded = useMemo(() => crowdedWeeks(state, project), [state, project])
  // The finish with weather and crews (G-57). The late finish's whose-days line (G-98) reads the change orders through the
  // office's view (PR 16b-ii); its money and the best offer wait for the money team's own state (16c).
  const outlook = useMemo(() => (building ? finishOutlook(state, project) : null), [state, project, building])
  // A likely finish (punch list #505): the card's own reading, on the chart's project, so a what-if copy moves it too.
  const likely = useMemo(() => (building ? likelyFinishFor(state, project, likelyReads ?? {}) : null), [state, project, building, likelyReads])
  // The money team's own state (16c, call 3): the chart's read with the money laid over it. Every dollar reads it, never the
  // chart's state: the late fee, what a way to get days back saves, the billing line.
  const moneyState = useMemo(() => (money ? scheduleMoneyState(state, project.id, money) : null), [money, state, project.id])
  const moneyProject = moneyState?.projects.find((p) => p.id === project.id) ?? null
  const late = useMemo(
    () => (building ? (moneyState && moneyProject && !inCopy ? lateFinish(moneyState, moneyProject) : lateFinish(state, project)) : null),
    [state, project, building, moneyState, moneyProject, inCopy],
  )
  const asked = late?.ask ?? null
  const peopleOf = useCallback((from: string, to: string) => peopleOnSite(state, project, from, to, crewCountsNow(project)), [state, project])
  // The chart's bars, for the card of the bar pressed: the chart draws the same ones.
  const bars = useMemo(() => ganttBars(m.items, m.float, holds, state.today, building, tails), [m, holds, state.today, building, tails])
  const [picked, setPicked] = useState<string | null>(null)
  // The chart's one company (G-13): its picker and the call list's Their work share it.
  const [company, setCompany] = useState<string | undefined>(undefined)
  const chartCompanies = useMemo(() => new Set(m.items.map((i) => i.company)), [m.items])
  // By company as a call list (G-115, 7c-ii): whoever's answer moves the chart, from the chart's own holds, on a job being
  // built. Since the Board's B2b-viii-a, with `followUp` and on the real schedule, Follow up and Work the list open the
  // Follow up sheet on the call list's people, with this job's reasons and the schedule's.
  const calls = useMemo(() => (building ? callList(state, project, holds) : null), [state, project, holds, building])
  const [sheet, setSheet] = useState<{ partnerId?: string; calling: boolean; lineId?: string } | null>(null)
  const sheetOn = followUp !== null && !inCopy
  // The weekly walk (G-52), work that finished early (G-37) and days back on a late job (G-82), PR 9d: for those who may
  // move a bar on a job being built; the pull and the days back only with `canPull`.
  const walkable = building && moves !== null
  // The walk records the real week, so it is not in the copy (PR 11, call 2); the pull and days back are moves, so they are.
  const walkShown = walkable && !inCopy
  const pullable = walkable && canPull
  const offer = useMemo(() => (pullable ? planPull(state, project) : null), [state, project, pullable])
  const daysBack = useMemo(
    () => (pullable && (lateFinish(state, project).late ?? 0) > 0 ? (moneyState && moneyProject && !inCopy ? recoveryOffers(moneyState, moneyProject) : recoveryOffers(state, project)) : null),
    [state, project, pullable, moneyState, moneyProject, inCopy],
  )
  // The billing line under a pull or a days-back move (9d's, 16c): the money team's only, and never in the copy, whose
  // plan the money state's real schedule cannot measure (PR 11, call 7).
  const billingOf = useMemo(
    () => (moneyState && moneyProject && !inCopy ? (plan: Pick<MovePlan, 'activities'>) => shiftWords(planBillingShift(moneyState, moneyProject, plan), 'will') : undefined),
    [moneyState, moneyProject, inCopy],
  )
  // What the whole copy does to the bills against the real schedule (call 7): the money team's sentence on the copy's line.
  const copyBills = useMemo(
    () => (inCopy && moneyState && moneyProject && copyProject?.schedule ? shiftWords(planBillingShift(moneyState, moneyProject, { activities: copyProject.schedule.activities }), 'will') : null),
    [inCopy, moneyState, moneyProject, copyProject],
  )
  const ghosts = useMemo(() => (inCopy ? whatIfGhosts(realProject) : null), [inCopy, realProject])
  // Tell the trades (PR 13b): on the real schedule only, a copy is never told.
  const [telling, setTelling] = useState(false)
  const tellOn = tell !== null
  const tellRead = tell?.changes ?? null
  const toTell = useMemo(() => (tellOn ? tradesToTell(state, realProject, tellRead) : []), [tellOn, state, realProject, tellRead])
  const untoldIds = useMemo(() => new Set(toTell.flatMap((c) => c.dates?.moves.map((m) => m.id) ?? [])), [toTell])
  const tellTip = useMemo(() => tellWords(toTell).tip, [toTell])
  const undoneTold = useMemo(() => new Map(toldThenUndone(state, realProject).map((u) => [u.move.id, u])), [state, realProject])
  const [keeping, setKeeping] = useState(false)
  const [walking, setWalking] = useState(false)
  const [pulling, setPulling] = useState(false)
  const [recovering, setRecovering] = useState<string | null>(null)
  // A move waiting on why it moved (PR 8a): every drag, pulled end and link goes through the window first.
  const [pending, setPending] = useState<PendingMove | null>(null)
  // Bring in their schedule (G-137, PR 12c): the first one, or one in place of a draft before Start.
  const [importing, setImporting] = useState<'first' | 'instead' | null>(null)
  // In or out of the copy: a window open on the other schedule closes, so nothing it shows is the wrong one's.
  const showCopy = (on: boolean) => {
    setPending(null)
    setPulling(false)
    setRecovering(null)
    setWalking(false)
    setKeeping(false)
    setTelling(false)
    onShow(on)
  }
  // What a dragged bar would push and do to the finish, drawn while it is dragged.
  const planOf = useCallback(
    (lineId: string, start: string, finish: string) => {
      const plan = planMove(project, lineId, start, finish)
      return plan && !plan.problem ? { pushed: plan.pushed.map((p) => ({ lineId: p.lineId, start: p.to.start, finish: p.to.finish })), words: plan.words } : null
    },
    [project],
  )
  useEffect(() => {
    if (picked) window.setTimeout(() => document.querySelector('[data-gc-opened-activity]')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 0)
  }, [picked])
  // Print or PDF (G-21): the job's words, and the customer's picture as their portal reads it.
  const printJob = useMemo<GanttPrintJob | null>(
    () =>
      m.finish
        ? {
            name: project.name,
            place: project.address,
            company: GC_COMPANY.name,
            by,
            finishWords: finishSentence(m.finish, m.contract),
            doneWords: building ? customerDoneWords(customerStanding(state, project)) : null,
            customer: customerSchedulePicture(state, project),
          }
        : null,
    [state, project, m, by, building],
  )

  const schedule = project.schedule
  if (!schedule || m.rows.length === 0) {
    const refusal = draftRefusal(project)
    return (
      <div style={{ display: 'grid', gap: '0.9rem' }}>
        <ScheduleWhy />
        {project.stage === 'pursuing' && !project.lostOn ? (
          // While we bid (G-45, PR 12b): the rough, drawn and redrawn by those who may move a bar.
          <GcRoughSchedule state={state} project={project} by={by} {...(moves ? { onDraw: moves.drawRough, onKeep: moves.keepRough } : {})} />
        ) : refusal ? (
          <Card>
            <div data-gc-draft-closed style={{ fontSize: '0.9rem' }}>
              <strong>No schedule is drawn.</strong> {refusal}
            </div>
          </Card>
        ) : (
          <>
            <DraftCard
              project={project}
              today={state.today}
              offered={templatesOffered(state)}
              busy={drawing}
              problem={drawProblem}
              onDraw={onDraw}
              {...(importRefusal(realProject) ? {} : { onImport: () => setImporting('first') })}
            />
            {/* We won it and the rough's weeks were not kept (PR 12b, gc 4's note): kept here with the day our bid went. */}
            {moves && <GcRoughKeep project={project} onKeep={moves.keepRough} />}
          </>
        )}
        {importing && (
          <GcScheduleImport
            state={state}
            project={realProject}
            replacing={importing === 'instead'}
            defaultStart={importing === 'instead' ? (realProject.startDate ?? realProject.schedule?.activities[0]?.start ?? draftStart(realProject, state.today)) : draftStart(realProject, state.today)}
            onMake={(schedule, words) => onBringIn(schedule, words, importing === 'instead')}
            onClose={() => setImporting(null)}
          />
        )}
      </div>
    )
  }

  const pickedBar = bars.find((b) => b.id === picked) ?? null
  // The opened bar's company, with Call (G-115), while its work is not done.
  const caller = calls && pickedBar && pickedBar.item.actual < 100 ? barCaller(state, project, pickedBar.id) : null
  return (
    <div style={{ display: 'grid', gap: '0.9rem' }}>
      <ScheduleWhy />
      {building ? (
        <>
          <Measures
            m={m}
            {...(outlook ? { outlook } : {})}
            {...(likely ? { likely } : {})}
            {...(late ? { late } : {})}
            {...(moneyState && daysBack?.[0] && !inCopy ? { best: daysBack[0] } : {})}
            // Ask for the days drafts a real change order, so never from the copy (PR 11, call 2).
            {...(inCopy ? {} : ask && asked ? { onAsk: () => ask.onAsk(asked) } : { askNote: 'The money team asks the customer for these days on Bill the customer.' })}
          />
          {ask?.said && (
            <div data-ask-said role="status" style={{ fontSize: '0.85rem' }}>
              {ask.said}
            </div>
          )}
        </>
      ) : (
        <Card>
          <strong>Drawing the schedule.</strong> <span style={{ color: 'var(--text-muted)' }}>Start locks this plan as the baseline. The measures read against it from then on.</span>
          {/* The first draft against the weeks we bid (G-45), and the template it was drawn from (G-44). */}
          {firstDraftAgainstBid(project) && <div style={{ marginTop: '0.35rem' }}>{firstDraftAgainstBid(project)}</div>}
          {schedule.template && <div style={{ marginTop: '0.35rem' }}>{drawnFromWords(schedule.template)}</div>}
          {/* Their schedule in its place (G-137, PR 12c): before Start, while nobody has walked or moved it. */}
          {moves && !inCopy && !importRefusal(realProject) && (
            <div style={{ marginTop: '0.4rem' }}>
              <Btn kind="quiet" onClick={() => setImporting('instead')}>
                Bring in their schedule instead
              </Btn>
            </div>
          )}
        </Card>
      )}
      {/* Days back on a late job (G-82, PR 9d): under the measures. */}
      {daysBack && <GcDaysBack state={!inCopy && moneyState ? moneyState : state} project={!inCopy && moneyProject ? moneyProject : project} offers={daysBack} onLook={setRecovering} />}
      <Card>
        {/* The walk's line and the pull's (G-52, G-37, PR 9d), over the chart. */}
        {/* The copy's line (G-81, PR 11): what it does against the real schedule, Keep and Throw it away. */}
        {inCopy && copy && (
          <GcWhatIfLine project={realProject} bills={copyBills} busy={copy.busy} problem={copy.problem} onKeep={() => setKeeping(true)} onThrowAway={copy.throwAway} onReal={() => showCopy(false)} />
        )}
        {!inCopy && copy?.problem && (
          <div role="alert" style={{ color: 'var(--text-red-700)', fontSize: '0.85rem', padding: '0 0 0.4rem' }}>
            {copy.problem}
          </div>
        )}
        {/* The change orders' holds did not read (punch list #507): the chart is whole without them, and says so. */}
        {holdsProblem && (
          <div data-change-order-holds-problem role="status" style={{ color: 'var(--text-amber-800)', fontSize: '0.85rem', padding: '0 0 0.4rem' }}>
            {holdsProblem} The bars show no change order’s hold until the schedule is opened again.
          </div>
        )}
        {/* After a Keep (PR 11's call 8): the companies the kept moves have not told, with Tell the trades. */}
        {tell && !inCopy && <GcWhatIfKept state={state} project={realProject} onTell={() => setTelling(true)} />}
        {walkShown && <GcWalkLine state={state} project={project} holds={holds} canPull={pullable} onWalk={() => setWalking(true)} />}
        {offer && <GcPullLine offer={offer} onPull={() => setPulling(true)} />}
        <GcGantt
          items={m.items}
          float={m.float}
          milestones={m.milestones}
          phases={project.schedule?.phases ?? []}
          holds={holds}
          tails={tails}
          waits={waits}
          lost={lost}
          lateSaid={lateSaid}
          logNotes={logNotes}
          uninsured={uninsured}
          peopleOf={peopleOf}
          crowded={crowded}
          {...(printJob && !inCopy ? { print: printJob } : {})}
          printFiling={{ projectId: project.id, customerId: project.customerId || null, customerName: project.owner || null }}
          {...(ghosts ? { real: ghosts } : {})}
          {...(copy ? { toolbarExtra: <GcWhatIfButton project={realProject} shown={inCopy} busy={copy.busy} onStart={copy.start} onShow={showCopy} /> } : {})}
          company={company}
          onCompany={setCompany}
          today={state.today}
          building={building}
          picked={picked}
          onPick={setPicked}
          callList={
            calls ? (
              // A line about a bar opens it; Their work shows only that company on the chart (G-13).
              <GcCallList
                list={calls}
                onReason={setPicked}
                theirWork={(person) => (chartCompanies.has(person.company) ? () => setCompany(person.company) : null)}
                {...(sheetOn ? { onFollowUp: (person: ProjectPerson, calling: boolean) => setSheet({ partnerId: callSheetId(person), calling }), onWorkList: () => setSheet({ calling: false }) } : {})}
              />
            ) : undefined
          }
          {...(moves && project.schedule
            ? {
                onMove: (lineId: string, start: string, finish: string) => setPending({ lineId, start, finish, after: project.schedule?.activities.find((a) => a.lineId === lineId)?.after ?? [] }),
                planOf,
                onLink: (from: string, to: string) => {
                  const a = project.schedule?.activities.find((x) => x.lineId === to)
                  if (a && !a.after.includes(from)) setPending({ lineId: to, start: a.start, finish: a.finish, after: [...a.after, from] })
                },
                onUnlink: (from: string, to: string) => {
                  const a = project.schedule?.activities.find((x) => x.lineId === to)
                  if (a) setPending({ lineId: to, start: a.start, finish: a.finish, after: a.after.filter((id) => id !== from) })
                },
                // A part of a split line dragged (G-39, PR 8b): its line's new span, and the part's days before and after.
                onMovePart: (lineId: string, partId: string, start: string, finish: string) => {
                  const a = project.schedule?.activities.find((x) => x.lineId === lineId)
                  const move = a ? partMoveOf(a, partId, start, finish) : null
                  if (move) setPending(move)
                },
              }
            : {})}
        />
      </Card>
      {/* The bar's form (PR 8b), for those who may move a bar: a change goes through Why it moved like a drag. */}
      {pickedBar && moves && (
        <GcActivityEditor
          key={pickedBar.id}
          project={project}
          row={pickedBar.item}
          rows={m.items}
          started={Boolean(project.startedOn)}
          today={state.today}
          onSave={(start, finish, after, limits) => setPending({ lineId: pickedBar.id, start, finish, after, limits })}
          // In the copy (PR 11, call 2): its dates and waits only; the real days, a place, the own work's and an inspection's buttons record what happened.
          {...(inCopy ? {} : { onActual: (actualStart: string | null, actualFinish: string | null) => moves.actual(pickedBar.id, actualStart, actualFinish) })}
          // Its trade not ready to start, or at work uninsured (G-77, G-138, PR 9d): first, under its name.
          ready={<GcNotReady state={state} project={project} lineId={pickedBar.id} />}
          place={
            // Where its work is (G-83, PR 9b): a trade's line only.
            !inCopy && pickedBar.item.pkg ? <GcPlaceLine project={project} lineId={pickedBar.id} trade={pickedBar.item.trade} label={pickedBar.item.label} onPlaces={moves.places} /> : undefined
          }
          extra={
            // The job's own work's buttons (G-38, PR 9a): done, not done, off the schedule.
            !inCopy && pickedBar.item.activity.added ? (
              <GcOwnWorkButtons
                activity={pickedBar.item.activity}
                today={state.today}
                onDone={(on) => moves.ownDone(pickedBar.id, on)}
                onRemove={async () => {
                  await moves.removeOwn(pickedBar.id, ownWorkOffWords(project, pickedBar.id))
                  setPicked(null)
                }}
                onReload={moves.reload}
              />
            ) : undefined
          }
          check={
            // An inspection not passed yet, on a job being built (PR 9a): passed or failed, today.
            !inCopy && building && pickedBar.item.activity.inspection && !pickedBar.item.activity.inspection.passedOn ? (
              <GcInspectionCheck
                project={project}
                activity={pickedBar.item.activity}
                today={state.today}
                hint="Our superintendent records it. A pass meets the milestone with the same name."
                onPass={() => moves.pass(pickedBar.id)}
                onFail={(failure, activities, words) => moves.fail(pickedBar.id, failure, activities, words)}
                onReload={moves.reload}
              />
            ) : undefined
          }
          onClose={() => setPicked(null)}
        />
      )}
      {/* The opened bar finished early, or right behind work that did (G-37, PR 9d). */}
      {pickedBar && offer && <GcPullBox offer={offer} lineId={pickedBar.id} onPull={() => setPulling(true)} />}
      {/* The opened line's parts (G-39, PR 9b): split, a part's dates through Why it moved, one bar again. */}
      {pickedBar && moves && !inCopy && !pickedBar.item.activity.inspection && !pickedBar.item.activity.added && (
        <GcPartsCard
          key={`parts:${pickedBar.id}`}
          project={project}
          activity={pickedBar.item.activity}
          pct={pickedBar.item.actual}
          by={by}
          onSplit={(parts, words) => moves.split(pickedBar.id, parts, words)}
          onJoin={(words) => moves.join(pickedBar.id, words)}
          onMovePart={setPending}
          onReload={moves.reload}
        />
      )}
      {pickedBar && (
        <GcScheduleBar bar={pickedBar} all={bars} today={state.today} building={building} caller={caller ? <GcBarCaller caller={caller} {...(sheetOn ? { onFollowUp: (calling: boolean) => setSheet({ partnerId: caller.partner.id, calling, lineId: pickedBar.id }) } : {})} /> : undefined} onClose={() => setPicked(null)} />
      )}
      {/* Trades say they will be late (G-117, PR 14c): take the day as a move, or push back. The real schedule's only. */}
      {moves && building && !inCopy && <GcLateNotices state={state} project={project} onTake={setPending} onPushBack={moves.pushBack} onReload={moves.reload} />}
      {inCopy && copy ? (
        <GcMoveHistory project={project} onUndo={copy.undo} onRedo={copy.redo} busy={copy.busy} trying />
      ) : moves ? (
        <GcMoveHistory
          project={project}
          onUndo={moves.undo}
          onRedo={moves.redo}
          busy={moves.busy}
          refused={moves.refused}
          problem={moves.problem}
          {...(tell
            ? {
                tell: {
                  count: toTell.length,
                  tip: tellTip,
                  onTell: () => setTelling(true),
                  of: (move: ScheduleMove) => ({ untold: untoldIds.has(move.id), answers: moveAnswerWords(state, move), undone: undoneTold.get(move.id) ?? null }),
                },
              }
            : {})}
        />
      ) : (
        <GcMoveHistory project={project} />
      )}
      {/* What the work waits on and where it is (PR 9b), the job's own work and the dates to meet (PR 9a), and the baseline (9b), for those who may move a bar. */}
      {moves && !inCopy && (
        <>
          <GcWaits state={state} project={project} rows={waits} items={m.items} onAdd={moves.addWait} onStep={moves.waitStep} onRemove={moves.removeWait} />
          <GcPlacesCard state={state} project={project} crowded={crowded} onPlaces={moves.places} />
          <GcAddOwnWork project={project} items={m.items} today={state.today} by={by} onAdd={moves.addOwn} onReload={moves.reload} />
          <GcMilestones
            project={project}
            milestones={schedule.milestones}
            onSave={moves.milestone}
            onRemove={moves.removeMilestone}
            door={<GcTheirDatesDoor state={state} project={realProject} onTake={moves.theirDates} />}
          />
          {/* The customer's schedule on its own (G-94, PR 15a), on a job being built: from the read's state, never the money read's. */}
          {building && <GcScheduleLetter state={state} project={project} by={by} onSend={moves.sendLetter} />}
          {schedule.baseline && <GcBaseline project={project} today={state.today} by={by} onBaseline={moves.baseline} onReload={moves.reload} />}
          {/* Templates (G-44, PR 12a): a job being built saves its schedule as one; every template is renamed or set aside here. */}
          {building && <GcTemplatesCard state={state} project={project} onSave={moves.saveTemplate} />}
          {/* Our superintendent's check (PR 14c): the trades' marks, our crew's own and the inspections due this week. */}
          {building && <GcVerifyCard project={project} rows={m.rows} today={state.today} onVerify={moves.verify} onCrewMark={moves.crewMark} onPass={moves.pass} onFail={moves.fail} onReload={moves.reload} />}
        </>
      )}
      {/* The window keeps its reason and words while the schedule reads again under it: keyed by the bar only. */}
      {moves && pending && (
        <GcMoveExplain key={pending.lineId} state={state} project={project} pending={pending} by={by} today={state.today} trying={inCopy} onSave={async (move, activities, words) => {
            await (inCopy && copy ? copy.save : moves.save)(move, activities, words)
          }} onReload={moves.reload} onClose={() => setPending(null)} />
      )}
      {importing && (
        <GcScheduleImport
          state={state}
          project={realProject}
          replacing={importing === 'instead'}
          defaultStart={importing === 'instead' ? (realProject.startDate ?? realProject.schedule?.activities[0]?.start ?? draftStart(realProject, state.today)) : draftStart(realProject, state.today)}
          onMake={(schedule, words) => onBringIn(schedule, words, importing === 'instead')}
          onClose={() => setImporting(null)}
        />
      )}
      {/* The walk, a pull and days back (PR 9d): each saves through the one move save, and the walk keeps its record. */}
      {moves && walking && !inCopy && (
        <GcScheduleWalk state={state} project={project} holds={holds} by={by} canPull={pullable} presses={{ save: moves.save, actual: moves.actual, walk: moves.walk, reload: moves.reload }} onClose={() => setWalking(false)} />
      )}
      {moves && pulling && (
        <GcPullWindow state={state} project={project} by={by} onSave={inCopy && copy ? copy.save : moves.save} onReload={moves.reload} onClose={() => setPulling(false)} trying={inCopy} {...(billingOf ? { billingOf } : {})} />
      )}
      {moves && recovering && (
        <GcRecoveryWindow
          key={recovering}
          state={!inCopy && moneyState ? moneyState : state}
          project={!inCopy && moneyProject ? moneyProject : project}
          offerKey={recovering}
          by={by}
          onSave={inCopy && copy ? copy.save : moves.save}
          onReload={moves.reload}
          onClose={() => setRecovering(null)}
          trying={inCopy}
          {...(billingOf ? { billingOf } : {})}
        />
      )}
      {/* Tell the trades (PR 13b): every company not told yet, one email each, then the record. */}
      {tell && telling && !inCopy && (
        <GcTellTrades state={state} project={realProject} changes={tellRead} changesProblem={tell.changesProblem ?? null} onTell={tell.onTell} onClose={() => setTelling(false)} />
      )}
      {/* Keep (G-81, PR 11): the kernel first, then the moves on the real schedule against the version read. */}
      {inCopy && copy && keeping && (
        <GcWhatIfKeep
          project={realProject}
          by={by}
          today={state.today}
          onKeep={copy.keep}
          onThrowAway={() => {
            setKeeping(false)
            copy.throwAway()
          }}
          onReload={copy.reload}
          onClose={() => setKeeping(false)}
        />
      )}
      {building && <LookAhead weeks={m.lookAhead} />}
      {sheet && followUp && (
        // The call list's people (G-115) on the Follow up sheet, with this job's reasons and the schedule's.
        <GcFollowUpSheet
          state={state}
          writes={followUp.writes}
          {...(followUp.fromCompany ? { fromCompany: followUp.fromCompany } : {})}
          me={followUp.me}
          {...(sheet.partnerId ? { startPartnerId: sheet.partnerId } : {})}
          startCalling={sheet.calling}
          onClose={() => setSheet(null)}
          {...(followUp.onLogged ? { onLogged: followUp.onLogged } : {})}
          list={(s) => {
            const job = s.projects.find((x) => x.id === project.id)
            return job ? callListFollowPeople(s, job, holds, sheet.lineId ?? null) : []
          }}
          title={project.name}
        />
      )}
    </div>
  )
}

/** Nothing drawn yet: the day the work starts, and a first draft from every line of every trade. */
function DraftCard({
  project,
  today,
  offered,
  busy,
  problem,
  onDraw,
  onImport,
}: {
  project: GcProject
  today: string
  /** The templates to start from (G-44, PR 12a). */
  offered: ScheduleTemplate[]
  busy: boolean
  problem: string | null
  onDraw: (start: string, templateId: string | null) => void
  /** Bring in their schedule (G-137, PR 12c). Unset: the job may not take one. */
  onImport?: () => void
}) {
  const [start, setStart] = useState(() => draftStart(project, today))
  const rough = roughFirstDraftWords(project)
  // From a template (G-44): the one the rough was drawn from, until another is picked.
  const own = project.rough?.template && project.rough.like ? { use: project.rough.template, lines: project.rough.like, ...(project.rough.rows ? { rows: project.rough.rows } : {}) } : undefined
  const [templateId, setTemplateId] = useState(own?.use.id ?? '')
  return (
    <Card>
      <div style={{ display: 'grid', gap: '0.5rem', fontSize: '0.9rem' }}>
        <div>
          <strong>No schedule is drawn yet.</strong> A first draft draws every line of every trade, the trades in build order. Each line waits on the one before it.
        </div>
        {rough && <div style={{ color: 'var(--text-600)' }}>{rough}</div>}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
            <span style={{ color: 'var(--text-muted)' }}>Work starts</span>
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} style={{ ...input, height: 30, boxSizing: 'border-box', padding: '0 0.45rem' }} />
          </label>
          <GcTemplatePick project={project} start={start} {...(project.rough ? { stageDays: project.rough.days } : {})} offered={offered} {...(own ? { own } : {})} value={templateId} onChange={setTemplateId} />
          <Btn kind="primary" disabled={!start || busy} onClick={() => onDraw(start, templateId || null)}>
            {busy ? 'Drawing…' : 'Draw a first draft'}
          </Btn>
        </div>
        {onImport && (
          <div style={{ display: 'grid', gap: '0.35rem', justifyItems: 'start' }}>
            <span style={{ color: 'var(--text-600)' }}>Or start from the schedule the customer or the architect handed us.</span>
            <Btn kind="plain" onClick={onImport}>
              Bring in their schedule
            </Btn>
          </div>
        )}
        {problem && (
          <div role="alert" style={{ color: 'var(--text-red-700)' }}>
            {problem}
          </div>
        )}
      </div>
    </Card>
  )
}
