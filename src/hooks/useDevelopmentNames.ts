import { useEffect, useState } from 'react'
import { readDevelopmentNames } from '../lib/addresses/developmentNamesIo'
import type { DevelopmentNames } from '../lib/addresses/paperSite'

const NONE: DevelopmentNames = new Map()

/**
 * The names of the developments a list's papers name (punch list #439), for the line that says a paper's site. It
 * reads again only when the set of ids changes. A read that fails answers no names: the line then says nothing of the
 * site, as it did before, and never stands in the way of the list.
 */
export function useDevelopmentNames(ids: ReadonlyArray<string>, read: (ids: ReadonlyArray<string>) => Promise<Map<string, string>> = readDevelopmentNames): DevelopmentNames {
  const [names, setNames] = useState<DevelopmentNames>(NONE)
  const asked = [...new Set(ids.filter(Boolean))].sort().join(',')
  useEffect(() => {
    if (!asked) {
      setNames(NONE)
      return
    }
    let live = true
    read(asked.split(',')).then(
      (got) => live && setNames(got),
      () => live && setNames(NONE),
    )
    return () => {
      live = false
    }
  }, [asked, read])
  return names
}
