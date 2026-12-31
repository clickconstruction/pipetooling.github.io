import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'

export type QuestionKey = {
  bid: string
  question: string
  kind: 'open' | 'answer'
}

export async function verifiedQuestionPlan(
  { bid, question, kind }: QuestionKey,
  signal: AbortSignal,
  existing?: ArrayBuffer,
  withFocus = false,
) {
  async function fetchPlan() {
    const file = await withSupabaseRetry<Blob>(
      async () => {
        const result = await supabase.functions.invoke<Blob>('plan-fetch', {
          body: { bid },
          signal,
        })
        const headers = result.response?.headers
        if (
          headers?.has('X-Plan-Note') ||
          Number(headers?.get('X-Plan-Parts') ?? 1) !== 1
        )
          throw new Error('Incomplete plan')
        return result
      },
      'open question plan',
      { maxRetries: 0 },
    )
    if (signal.aborted) return
    if (!(file instanceof Blob) || !file.size || file.size > 12 * 1024 * 1024)
      throw new Error('plan')
    return file.arrayBuffer()
  }
  const bytes = existing ?? (await fetchPlan())
  if (!bytes || signal.aborted) return
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const digest = Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
  if (signal.aborted) return
  const matched = await withSupabaseRetry(
    () =>
      supabase.rpc('astra_bid', {
        p_bid: bid,
        p_action: 'question_plan',
        p_answer: JSON.stringify({
          digest,
          kind,
          question,
          focus: withFocus ? 1 : undefined,
        }),
      }),
    'verify question plan',
    { maxRetries: 0 },
  )
  if (signal.aborted) return
  if (
    withFocus &&
    matched &&
    typeof matched === 'object' &&
    'focus' in matched &&
    Array.isArray(matched.focus)
  )
    return { bytes, digest, focus: matched.focus }
  return matched === true ? { bytes, digest, focus: [] } : null
}
