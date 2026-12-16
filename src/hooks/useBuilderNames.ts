import { useCallback, useEffect, useMemo, useState } from 'react'
import { EMPTY_NAMES_BOOK, namesBook, type NamesBook } from '../lib/research/builderNames'
import { loadBuilderNameAnswers } from '../lib/research/builderNamesIo'
import { formatErrorMessage } from '../utils/errorHandling'

/**
 * The names a person folded together, for Builders (punch list #465, step 6): read once for the list, and
 * again when `reload` is called after a press. `ready` is false while it reads and before the table is on the
 * database, so the press that writes it stays off the page. A read that fails leaves the list as the
 * database counts it, one row a name, and `error` says why.
 */
export function useBuilderNames(): { book: NamesBook; ready: boolean; error: string | null; reload: () => void } {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof loadBuilderNameAnswers>> | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [asked, setAsked] = useState(0)

  useEffect(() => {
    let live = true
    loadBuilderNameAnswers()
      .then((list) => {
        if (!live) return
        setRows(list)
        setError(null)
      })
      .catch((e) => {
        if (live) setError(formatErrorMessage(e))
      })
    return () => {
      live = false
    }
  }, [asked])

  const book = useMemo(() => (rows ? namesBook(rows) : EMPTY_NAMES_BOOK), [rows])
  const reload = useCallback(() => setAsked((n) => n + 1), [])
  return { book, ready: rows != null, error, reload }
}
