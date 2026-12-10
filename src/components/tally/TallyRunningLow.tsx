/**
 * The Tally's On site tab, Running low (punch list #503, PR 2b): the job's parts that need an order, soonest first,
 * above its boxes. It is the screen a helper or a sub opens, so the person at the box reads it before the box is
 * empty. The section is the site's own (`materials/SiteRunningLow.tsx`) over this one job's rows, and a box's chip
 * opens the box in place.
 *
 * The one Settings number is read only once a part has a pace: with none, nothing can be low under any number, so a
 * job with no Used rows adds no read.
 */
import { useOptionalAuth } from '../../hooks/useAuth'
import { useRunningLowDays } from '../../hooks/useRunningLowDays'
import { lastCountedByBox, type Container, type ContainerLine, type Movement, type Place } from '../../lib/materials/onSite'
import { LEDGER_READ_CAP, anyPartPaced, paceWindowWhole, runningLowRows, useByRow, type PartUse } from '../../lib/materials/runningLow'
import { sitePartRows } from '../../lib/materials/siteRollup'
import SiteRunningLow from '../materials/SiteRunningLow'

type Props = {
  jobId: string
  containers: ReadonlyArray<Container>
  places: ReadonlyArray<Place>
  lines: ReadonlyArray<ContainerLine>
  movements: ReadonlyArray<Movement>
  now: Date
  onOpenBox: (containerId: string) => void
}

export default function TallyRunningLow(props: Props) {
  const use = useByRow(props.movements, props.now)
  if (!anyPartPaced(use)) return null
  return <Paced {...props} use={use} />
}

function Paced({ jobId, containers, places, lines, movements, now, onOpenBox, use }: Props & { use: ReadonlyMap<string, PartUse> }) {
  const auth = useOptionalAuth()
  const lowDays = useRunningLowDays()
  const rows = sitePartRows([{ jobId, label: '', containers, places, lines, lastCounted: lastCountedByBox(movements) }], now)
  const low = runningLowRows({ rows, use, lowUnderDays: lowDays.days })
  return <SiteRunningLow rows={low} lowUnderDays={lowDays.days} whole={paceWindowWhole(movements, movements.length >= LEDGER_READ_CAP, now)} canSet={auth?.role === 'dev'} onKeepDays={lowDays.keep} onOpenBox={onOpenBox} />
}
