import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { robotFixturesWaiting, type RobotFixturesWaitSource, type RobotFixturesWaiting } from '../lib/bids/robotFixturesNeedsYou'
import type { RobotStageRow } from '../lib/bids/robotStage'
import { besideOffered } from '../lib/bids/robotWay'
import { useIsDigitalTwin } from './useIsDigitalTwin'
import { useRobotFixturesChecked } from './useRobotFixturesChecked'
import { useRobotProgress } from './useRobotProgress'
import { useRobotsBeside } from './useRobotsBeside'

type BesideBid = RobotFixturesWaitSource & { robot_opt_out: boolean | null }

/**
 * The robot's fixtures that wait on her check, for the Dashboard's Needs you (punch list #468, step 3). Three
 * reads, each only when the one before it found something: her own live bids set Beside me, the robots'
 * progress on those, and her finished checks. A person with no bid beside her makes the first read and no other.
 *
 * Null while disabled or when nothing waits. Fail-soft: a failed read says nothing.
 */
export function useRobotFixturesWaiting(enabled: boolean, userId: string | null | undefined): RobotFixturesWaiting | null {
  const on = enabled && !!userId
  const { settings } = useRobotsBeside(on)
  const isDigitalTwin = useIsDigitalTwin()
  const [held, setHeld] = useState<{ userId: string; bids: readonly BesideBid[] }>({ userId: '', bids: [] })

  useEffect(() => {
    if (!on || !userId) return
    let alive = true
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('bids')
          .select('id, bid_number, project_name, bid_date_sent, robot_opt_out')
          .eq('estimator_id', userId)
          .eq('robot_way', 'beside')
          .is('outcome', null)
          .is('bid_date_sent', null)
          .limit(200)
        if (!alive || error) return
        setHeld({ userId, bids: (data ?? []) as BesideBid[] })
      } catch {
        /* nothing is said */
      }
    })()
    return () => {
      alive = false
    }
  }, [on, userId])

  const bids = useMemo(
    () => (on && held.userId === userId ? held.bids.filter((b) => !b.robot_opt_out && besideOffered({ settings, userId, projectName: b.project_name, isDigitalTwin })) : []),
    [on, held, userId, settings, isDigitalTwin],
  )
  const bidIds = useMemo(() => bids.map((b) => b.id), [bids])
  const progress = useRobotProgress(bidIds, { enabled: on && bidIds.length > 0 })
  // Step 4: once the robot has gone on without her check the line goes, since her check no longer steers the bid.
  const foundIds = useMemo(() => (progress.rows as readonly RobotStageRow[]).filter((r) => !!r.fixtures_at && r.went_on_kind !== 'unchecked').map((r) => r.bid_id), [progress.rows])
  const { byBid: checked } = useRobotFixturesChecked(foundIds, { enabled: on && foundIds.length > 0 })

  return useMemo(() => {
    if (!on || foundIds.length === 0) return null
    const waiting = robotFixturesWaiting(bids, progress.rows as readonly RobotStageRow[], checked)
    return waiting.count > 0 ? waiting : null
  }, [on, foundIds, bids, progress.rows, checked])
}
