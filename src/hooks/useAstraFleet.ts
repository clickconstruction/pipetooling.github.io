import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { AstraFleet } from '../lib/bids/astraFleet'
import type { ReadState } from '../lib/bids/aiBoardReads'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import { withSupabaseRetry } from '../utils/errorHandling'

const db = supabase as unknown as SupabaseClient
const roles = ['dev', 'estimator', 'master_technician', 'assistant', 'controller']

export function useAstraFleet(id: string | null | undefined, role: string | null | undefined, enabled = true) {
  const identity = enabled && id && role && roles.includes(role) ? id + '/' + role : null
  const [result, set] = useState<{ identity: string; fleet: AstraFleet | null; failure: OfflineRecoveryLastError | null }>()
  const version = useRef({ value: 0 })
  const refresh = useCallback(async () => {
    if (!identity) return
    const request = ++version.current.value
    try {
      const fleet = await withSupabaseRetry<AstraFleet | null>(() => db.rpc('astra_fleet'), 'read Astra workload')
      if (fleet != null && !Array.isArray(fleet.rows)) throw new Error('Invalid Astra response')
      if (request === version.current.value) set({ identity, fleet, failure: null })
    } catch (err) {
      if (request === version.current.value) set({ identity, fleet: null, failure: recoveryFailureFromError(err, 'Astra’s work did not load.') })
    }
  }, [identity])
  const current = identity && result?.identity === identity ? result : undefined
  const delay = (current?.fleet?.rows.length || current?.fleet?.teamQuestions?.length) ? 15000 : 60000
  useEffect(() => {
    if (!identity) return
    const pending = version.current
    void refresh()
    return () => {
      ++pending.value
    }
  }, [identity, refresh])
  useEffect(() => {
    if (!identity) return
    const check = () => {
      if (!document.hidden) void refresh()
    }
    const timer = window.setInterval(check, delay)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [delay, identity, refresh])
  // Nobody reads Astra without an identity, so there is nothing to wait for.
  const read: ReadState = !identity ? 'read' : !current ? 'reading' : (current.failure ?? 'read')
  return { fleet: current?.fleet, read, refresh, identity }
}
