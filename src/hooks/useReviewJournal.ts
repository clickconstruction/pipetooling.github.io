import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { formatErrorMessage, withSupabaseRetry } from '../utils/errorHandling'
import type { AstraBid } from '../lib/bids/astraBid'
import { currentDecisions, type Choice, type Visit } from '../lib/bids/reviewJournal'

export type ReviewJournal = ReturnType<typeof useReviewJournal>

export function useReviewJournal(bid: string, view?: AstraBid | null) {
  const [visit, setVisit] = useState<Visit>()
  const [error, fail] = useState('')
  const [busy, pending] = useState(false)
  const [notice, report] = useState('')
  const writing = useRef(false)
  const event = view?.event
  const reviewKey = view?.reviewKey
  const latest = currentDecisions(visit)

  useEffect(() => {
    if (!reviewKey || !event) return
    let cancelled = false
    let started = false
    const read = () => {
      if (started || cancelled || document.visibilityState === 'hidden') return
      started = true
      void withSupabaseRetry(
        () =>
          supabase.rpc('astra_bid', {
            p_bid: bid,
            p_event: event,
            p_action: 'review_visit',
            p_answer: JSON.stringify({ reviewKey }),
          }),
        'open estimator history',
        { maxRetries: 0 },
      )
        .then((data) => {
          if (cancelled) return
          const record = data as unknown as Visit | null
          if (!record?.current || !Array.isArray(record.history))
            throw new Error('Review changed or unavailable.')
          setVisit(record)
        })
        .catch((e) => {
          if (!cancelled) fail(formatErrorMessage(e, 'Could not open saved decisions.'))
        })
    }
    // A picker, background tab or discarded development mount is not a visit.
    const timer = window.setTimeout(read, 0)
    document.addEventListener('visibilitychange', read)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [bid, event, reviewKey])

  async function save(subject: string, choice: Choice, detail = '') {
    if (!visit || !event || !reviewKey || writing.current || error) return false
    const supersedes = latest.get(subject)?.id ?? null
    writing.current = true
    pending(true)
    report('')
    try {
      const payload = { reviewKey, subject, choice, detail: detail.trim(), supersedes }
      const reply = await withSupabaseRetry(
        () =>
          supabase.rpc('astra_bid', {
            p_bid: bid,
            p_event: event,
            p_action: 'review_decide',
            p_answer: JSON.stringify(payload),
          }),
        'record estimator decision',
        { maxRetries: 0 },
      )
      const receipt = reply as unknown as { saved: string; at: string } | null
      if (!receipt?.saved || !receipt.at) {
        fail('Could not confirm this decision. Another tab or the estimate may have changed.')
        return false
      }
      const entry = {
        id: receipt.saved,
        at: receipt.at,
        revision: visit.current.revision,
        subject,
        choice,
        detail: detail.trim(),
        supersedes,
      }
      setVisit({ ...visit, history: [entry, ...visit.history] })
      report('Saved to your decision history.')
      return true
    } catch (e) {
      fail(formatErrorMessage(e, 'Could not confirm the save.'))
      return false
    } finally {
      writing.current = false
      pending(false)
    }
  }
  function active(subject: string) {
    const entry = latest.get(subject)
    return entry && entry.revision === visit?.current.revision ? entry : undefined
  }
  return { visit, latest, save, active, busy, notice, error, disabled: busy || !!error || !visit }
}
