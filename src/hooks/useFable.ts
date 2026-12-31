import { useState, useEffect, useCallback, useRef } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'
import { holds, type Status, type Pick, type History } from '../lib/bids/fableReview'
const db = supabase as unknown as SupabaseClient
const savedEvent = 'fable-review-saved'
export function useFableHistory(bid: string) {
  const [rows, set] = useState<History[]>([])
  useEffect(() => {
    let active = true
    const read = () =>
      void withSupabaseRetry(() => db.rpc('fable_bid', { p_bid: bid, p_action: 'history' }), 'Read estimate history')
        .then((data) => {
          if (active) set(Array.isArray(data) ? data : [])
        })
        .catch(() => {
          if (active) set([])
        })
    read()
    window.addEventListener(savedEvent, read)
    return () => {
      active = false
      window.removeEventListener(savedEvent, read)
    }
  }, [bid])
  return rows
}
export function useFable(bid: string) {
  const [status, set] = useState<Status | null>(null),
    [busy, work] = useState(false),
    [error, fail] = useState('')
  const version = useRef({ value: 0 }),
    sending = useRef(false)
  const read = useCallback(async () => {
    if (sending.current) return
    const at = ++version.current.value
    try {
      const value = await withSupabaseRetry(() => db.rpc('fable_bid', { p_bid: bid }), 'Check Fable')
      if (version.current.value === at) {
        set(value as Status | null)
        if (!value) fail('')
      }
    } catch {
      if (version.current.value === at) {
        set(null)
        fail('Could not check Fable. Refresh Robot Review.')
      }
    }
  }, [bid])
  useEffect(() => {
    const current = version.current
    void read()
    return () => {
      ++current.value
    }
  }, [read])
  const polling = status?.state === 'running' || status?.state === 'waiting' || status?.state === 'available'
  useEffect(() => {
    if (polling) {
      const id = window.setInterval(() => void read(), 30000)
      return () => clearInterval(id)
    }
  }, [polling, read])
  async function send(action: 'both' | 'add' | 'retry' | 'save', lines?: Pick[]) {
    if (!status || sending.current) return false
    const at = ++version.current.value
    sending.current = true
    work(true)
    fail('')
    try {
      if (action === 'save') {
        const value = await withSupabaseRetry(
          () =>
            db.rpc('fable_bid', {
              p_bid: bid,
              p_action: 'save',
              p_job: status.job,
              p_event: status.event,
              p_review: { lines, revision: status.reviews?.length ?? 0 },
            }),
          'Save review draft',
          { maxRetries: 0 },
        )
        if (!value) throw new Error('The review changed. Refresh before saving.')
        if (at === version.current.value) {
          set(value as Status)
          window.dispatchEvent(new Event(savedEvent))
        }
      } else {
        const { data, error } = await supabase.functions.invoke('fable-estimate', {
          body: { bid, event: status.event, job: status.job, action },
        })
        if (error) throw new Error('Request unconfirmed. Refresh before retrying.')
        if (data?.state === 'held') throw new Error(holds[data.reason] || 'Check the connection before retrying.')
      }
      return true
    } catch (e) {
      if (at === version.current.value) fail(formatErrorMessage(e, 'Check the latest review before retrying.'))
      return false
    } finally {
      sending.current = false
      if (version.current.value === at) {
        work(false)
        if (action !== 'save') void read()
      }
    }
  }
  return { status, busy, error, read, send }
}
