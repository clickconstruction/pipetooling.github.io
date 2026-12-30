import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { withSupabaseRetry } from '../utils/errorHandling'
import type { ProjectReference } from '../lib/research/plumbingHistory'

const db = supabase as unknown as SupabaseClient
const columns = 'bid_id, declared, source, reference, verified, revision, saved_at'
export function useProjectReferences(reader: string | null) {
  const [result, setResult] = useState<{ reader: string; rows: ReadonlyMap<string, ProjectReference> | null }>()
  const sequence = useRef(0)
  const invalidate = useCallback(() => {
    sequence.current++
  }, [])
  const refresh = useCallback(async () => {
    if (!reader) return
    const request = ++sequence.current
    try {
      const rows = new Map<string, ProjectReference>()
      for (let start = 0; ; start += 500) {
        const page = await withSupabaseRetry<ProjectReference[]>(
          () =>
            db
              .from('bid_project_references')
              .select(columns)
              .order('bid_id')
              .range(start, start + 499)
              .returns<ProjectReference[]>(),
          'load reported project values',
        )
        if (request !== sequence.current) return
        for (const row of page) rows.set(row.bid_id, row)
        if (page.length < 500) break
      }
      setResult({ reader, rows })
    } catch {
      if (request === sequence.current) setResult({ reader, rows: null })
    }
  }, [reader])
  useEffect(() => {
    void refresh()
    const onFocus = () => {
      void refresh()
    }
    if (reader) window.addEventListener('focus', onFocus)
    return () => {
      invalidate()
      window.removeEventListener('focus', onFocus)
    }
  }, [refresh, reader, invalidate])

  async function save(
    id: string,
    before: ProjectReference | undefined,
    values: Pick<ProjectReference, 'declared' | 'source' | 'reference' | 'verified'>,
  ) {
    if (!reader || result?.reader !== reader || !result.rows) throw Error('Reload references')
    const saved = await withSupabaseRetry<ProjectReference>(
      () => {
        const table = db.from('bid_project_references')
        const write = before
          ? table.update(values).eq('bid_id', id).eq('revision', before.revision)
          : table.insert({ bid_id: id, ...values })
        return write.select(columns).single<ProjectReference>()
      },
      'save reported project values',
      { maxRetries: 0 },
    )
    invalidate()
    setResult((previous) =>
      previous?.reader === reader && previous.rows
        ? { reader, rows: new Map(previous.rows).set(id, saved) }
        : previous,
    )
  }
  return { rows: reader && result?.reader === reader ? result.rows : undefined, refresh, save }
}
