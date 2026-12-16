import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { onNoteTagsChanged } from '../lib/jobs/noteTagsIo'
import { withSupabaseRetry } from '../utils/errorHandling'

const EMPTY: ReadonlyMap<string, string[]> = new Map()

/**
 * Who each task waits on (punch list #375): the names tagged in a note on it and not yet answered,
 * by task. Review's board draws them beside a row's note count. One read for the tasks listed,
 * chunked so a wide board cannot overflow the address, and read again when a tag changes in this
 * tab. A read that fails draws nothing: the words are an addition to a row that reads whole.
 */
export function useOpenTaskTagNames(itemIds: readonly string[]): ReadonlyMap<string, string[]> {
  const key = useMemo(() => [...new Set(itemIds)].sort().join(','), [itemIds])
  // Returning to the same tasks after a reset starts a new board, even when the IDs match.
  const ids = useMemo(() => (key ? key.split(',') : []), [key])
  const [state, setState] = useState<{ ids: string[]; byItem: ReadonlyMap<string, string[]> } | null>(null)
  const [changed, setChanged] = useState(0)
  useEffect(() => (key ? onNoteTagsChanged(() => setChanged((n) => n + 1)) : undefined), [key])

  useEffect(() => {
    if (!ids.length) return
    let live = true
    const chunks: string[][] = []
    for (let i = 0; i < ids.length; i += 150) chunks.push(ids.slice(i, i + 150))
    const reads = chunks.map((chunk) => withSupabaseRetry(
      () => supabase.from('task_note_tags').select('item_id, tagged_name, created_at').is('cleared_at', null).in('item_id', chunk),
      'read task note tags',
      { maxRetries: 0 },
    ))
    void Promise.all(reads).then((results) => {
      if (!live) return
      const rows = results.flatMap((data) => data ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at))
      const byItem = new Map<string, string[]>()
      for (const r of rows) {
        const names = byItem.get(r.item_id) ?? []
        if (!names.includes(r.tagged_name)) names.push(r.tagged_name)
        byItem.set(r.item_id, names)
      }
      setState({ ids, byItem })
    }, () => {
      // The person summary spans chunks. Never show part of it or keep an older answer.
      if (live) setState(null)
    })
    return () => {
      live = false
    }
  }, [ids, changed])

  return state?.ids === ids ? state.byItem : EMPTY
}
