/**
 * The Tally's On site tab, Running low (punch list #503, PR 2b): the job's parts that need an order, soonest first,
 * above its boxes. It is the screen a helper or a sub opens, so the person at the box reads it before the box is
 * empty. The section is the site's own (`materials/SiteRunningLow.tsx`) over this one job's rows, and a box's chip
 * opens the box in place.
 *
 * Each row ends in its ask (PR 3, `runningLowAsk.ts`). A seat the table lets file a parts request reads
 * **Ask for 6 more**, which hands the row up to the tab's own ask sheet with the count filled in. Every other seat
 * reads **Tell the office**, which writes one plain line on the job's thread and then says so in the press's place.
 *
 * The office's own marks are one short read the lists of a visit share (`useLowMarks`). The one Settings number is
 * read only once a part could be low: one has a pace, or the office marked a part. With neither, nothing can be low
 * under any number, so a job with no Used rows in a book with no marks adds no further read.
 */
import { useState } from 'react'
import { useToastContext } from '../../contexts/ToastContext'
import { useOptionalAuth } from '../../hooks/useAuth'
import { useLowMarks } from '../../hooks/useLowMarks'
import { useRunningLowDays } from '../../hooks/useRunningLowDays'
import { lastCountedByBox, type Container, type ContainerLine, type Movement, type Place } from '../../lib/materials/onSite'
import { postJobThreadNoteBody } from '../../lib/jobs/postJobThreadNote'
import { marksByKey, type PartLowMark } from '../../lib/materials/lowMark'
import { LEDGER_READ_CAP, anyPartCouldBeLow, paceWindowWhole, runningLowRows, useByRow, type PartUse, type RunningLowRow } from '../../lib/materials/runningLow'
import { TOLD_THE_OFFICE, lowRowPress, tellOfficeLine, tellRefusedWords, toldOfficeToast } from '../../lib/materials/runningLowAsk'
import { sitePartRows } from '../../lib/materials/siteRollup'
import SiteRunningLow, { type RunningLowRowPress } from '../materials/SiteRunningLow'

type Props = {
  jobId: string
  containers: ReadonlyArray<Container>
  places: ReadonlyArray<Place>
  lines: ReadonlyArray<ContainerLine>
  movements: ReadonlyArray<Movement>
  now: Date
  onOpenBox: (containerId: string) => void
  /** The signed-in person, who a request is filed by and a thread line is written by. */
  byUserId: string | null
  /** **Ask for 6 more**: the tab opens its ask sheet on the row, with the count filled in. */
  onAsk: (row: RunningLowRow) => void
  /** The thread line's write; a test hands its own. */
  tell?: (jobId: string, authorUserId: string, body: string) => Promise<boolean>
  /** The marks' read; a test hands its own. */
  readMarks?: () => Promise<{ parts: PartLowMark[]; error: string | null }>
}

export default function TallyRunningLow(props: Props) {
  const lowMarks = useLowMarks(props.readMarks)
  const use = useByRow(props.movements, props.now)
  const marks = marksByKey(lowMarks.parts)
  if (!anyPartCouldBeLow(use, marks)) return null
  return <Paced {...props} use={use} marks={marks} marksRead={!lowMarks.failed} />
}

function Paced({ jobId, containers, places, lines, movements, now, onOpenBox, byUserId, onAsk, tell = postJobThreadNoteBody, use, marks, marksRead }: Props & { use: ReadonlyMap<string, PartUse>; marks: ReadonlyMap<string, number>; marksRead: boolean }) {
  const auth = useOptionalAuth()
  const { showToast } = useToastContext()
  // Tell the office, by row key: the line is going, or it is on the thread. Held for this visit to the tab.
  const [told, setTold] = useState<Readonly<Record<string, 'busy' | 'done'>>>({})
  const lowDays = useRunningLowDays()
  const rows = sitePartRows([{ jobId, label: '', containers, places, lines, lastCounted: lastCountedByBox(movements) }], now)
  const low = runningLowRows({ rows, use, marks, lowUnderDays: lowDays.days })
  const tellOffice = (row: RunningLowRow) => {
    if (!byUserId) {
      showToast('Sign in again to tell the office.', 'error')
      return
    }
    setTold((t) => ({ ...t, [row.key]: 'busy' }))
    void tell(jobId, byUserId, tellOfficeLine(row)).then((ok) => {
      setTold((t) => {
        const { [row.key]: _was, ...rest } = t
        return ok ? { ...rest, [row.key]: 'done' } : rest
      })
      showToast(ok ? toldOfficeToast(row) : tellRefusedWords(row), ok ? 'success' : 'error')
    })
  }
  const rowPress = (row: RunningLowRow): RunningLowRowPress => {
    const press = lowRowPress(row, auth?.role)
    if (press.kind === 'ask') return { label: press.label, onPress: () => onAsk(row) }
    return told[row.key] === 'done' ? { done: TOLD_THE_OFFICE } : { label: press.label, busy: told[row.key] === 'busy', onPress: () => tellOffice(row) }
  }
  return <SiteRunningLow rows={low} lowUnderDays={lowDays.days} whole={paceWindowWhole(movements, movements.length >= LEDGER_READ_CAP, now)} marksRead={marksRead} canSet={auth?.role === 'dev'} onKeepDays={lowDays.keep} onOpenBox={onOpenBox} rowPress={rowPress} />
}
