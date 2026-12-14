import {plainSentence} from '../valuesInPlace'
import { APP_CALENDAR_TZ } from '../../utils/dateUtils'
import type { AstraRow } from './astraFleet'
import type { RobotProgressRow } from './robotProgress'
import type { RobotLine } from './robotLine'

const shortTime = new Intl.DateTimeFormat('en-US', { timeZone: APP_CALENDAR_TZ, hour: 'numeric', minute: '2-digit' })
const shortDate = new Intl.DateTimeFormat('en-US', {
  timeZone: APP_CALENDAR_TZ,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})
function stamp(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return null
  const time = Date.parse(value)
  return { time, label: shortTime.format(time), day: shortDate.format(time) }
}
export type PipelineEntry = {
  id: string
  kind: 'queue' | 'active' | 'finished' | 'waiting' | 'hold'
  text: string
  detail: string
  row?: AstraRow
  time: number
}

export function pipelineEntry(
  id: string,
  row: AstraRow | undefined,
  progress: RobotProgressRow | null,
  line: RobotLine | null,
  total: number,
): PipelineEntry | null {
  if (row?.state === 'queued')
    return {
      id,
      row,
      kind: 'queue',
      text: 'Queued for the next available robot.',
      detail: [
        row.answered ? 'Answer saved' : row.promoted ? 'Moved to front' : '',
        row.position === 1 ? 'Up next' : row.position ? '#' + row.position + ' of ' + total : 'Waiting for pickup',
      ]
        .filter(Boolean)
        .join(' · '),
      time: 0,
    }
  if (row?.state === 'waiting')
    return {
      id,
      row,
      kind: 'waiting',
      text: row.hidden ? 'Astra paused on a hidden question.' : row.mine ? 'A robot needs your answer.' : 'Waiting for the assigned estimator.',
      detail: 'Question',
      time: 0,
    }
  if (row && ['held', 'stale', 'reassigned'].includes(row.state))
    return { id, row, kind: 'hold', text: line?.head ?? 'On hold', detail: line?.line ?? 'Check the request', time: 0 }
  if (!row && (!progress || progress.run_status === 'void' || !line || ['left', 'none', 'waits'].includes(line.group)))
    return null
  const start = stamp(row ? row.pickupAt : progress?.claimed_at)
  const end = stamp(row ? row.completedAt : progress?.locked_at)
  if (row ? row.state === 'approved' || row.state === 'review' : !!end) {
    const duration = start && end && end.time >= start.time ? Math.round((end.time - start.time) / 60000) : null
    const text =
      start && end && duration !== null
        ? 'A robot started at ' +
          start.label +
          (start.day === end.day ? '' : ' on ' + start.day) +
          ' and finished at ' +
          end.label +
          '.'
        : end
          ? 'A robot finished at ' + end.label + '.'
          : 'A robot finished this count.'
    const state = row
      ? row.state === 'review'
        ? row.hidden ? 'Hidden until review' : 'Review draft'
        : 'Approved'
      : line?.group === 'blind'
        ? 'Sealed until sent'
        : 'Finished'
    return {
      id,
      row,
      kind: 'finished',
      text,
      detail: [state, end?.day, duration !== null ? duration + ' min' : ''].filter(Boolean).join(' · '),
      time: end?.time ?? 0,
    }
  }
  if (row ? row.state === 'running' : line?.group === 'working') {
    return {
      id,
      row,
      kind: 'active',
      text: start ? 'A robot picked this up at ' + start.label + '.' : 'A robot picked this up.',
      detail: line?.line ? plainSentence(line.line) : 'Working',
      time: start?.time ?? 0,
    }
  }
  return null
}

export function queueAction(item: PipelineEntry | undefined, undoEvent: string | null) {
  const row = item?.row
  if (!row?.mine || !row.queueEvent || row.state !== 'queued' || !row.position) return null
  if (row.promoted && row.queueEvent === undoEvent) return 'undo_front'
  return row.position > 1 ? 'front' : null
}
