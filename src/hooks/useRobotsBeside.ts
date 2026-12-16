import { useEffect, useState } from 'react'
import { loadRobotsBeside, onRobotsBeside, robotsBesideLoaded, robotsBesideNow } from '../lib/bids/robotsBesideStore'
import type { RobotsBesideSettings } from '../lib/bids/robotWay'

/**
 * Who is offered *Beside me* (punch list #468, step 2): the shared settings row, read once a page load
 * (`robotsBesideStore.ts`). Before the read lands it answers the defaults, under which only a ZZ bid is offered it.
 */
export function useRobotsBeside(enabled = true): { settings: RobotsBesideSettings; loaded: boolean } {
  const [settings, setSettings] = useState<RobotsBesideSettings>(robotsBesideNow)
  const [loaded, setLoaded] = useState<boolean>(robotsBesideLoaded)
  useEffect(() => {
    if (!enabled) return
    const off = onRobotsBeside((s) => {
      setSettings(s)
      setLoaded(true)
    })
    void loadRobotsBeside().then((s) => {
      setSettings(s)
      setLoaded(robotsBesideLoaded())
    })
    return off
  }, [enabled])
  return { settings, loaded }
}
