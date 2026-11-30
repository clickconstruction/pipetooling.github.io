import { useEffect, useMemo, useState } from 'react'
import { NO_PLACES, byAddressSentence, groupByAddress, placesOf, sortedLines, type Places, type SortedLine } from '../lib/addresses/byAddress'
import { readAnswers } from '../lib/addresses/placeAnswersIo'
import type { BatchNoun } from '../lib/batchWords'

/**
 * A list sorted by address (punch list #456, step 8). Off, the rows stand as the list read them. On, they stand under
 * their addresses, the rows with no address last. The rules are `lib/addresses/byAddress.ts`.
 *
 * Two spellings a person answered **Same place** stand under one address. Those answers are read once, the first time
 * a list is sorted, and kept for the page. They are a help and never a gate: a read that fails, or a role that reads
 * none, sorts by the cleaned key alone, and the list is still whole.
 */
let keptPlaces: Places | null = null
let readingPlaces: Promise<Places> | null = null

function placesRead(): Promise<Places> {
  if (keptPlaces) return Promise.resolve(keptPlaces)
  if (!readingPlaces) {
    readingPlaces = readAnswers()
      .then((answers) => {
        keptPlaces = placesOf(answers)
        return keptPlaces
      })
      .catch(() => NO_PLACES)
      .finally(() => {
        readingPlaces = null
      })
  }
  return readingPlaces
}

/** Forget the kept answers. For tests. */
export function forgetAddressSortPlaces(): void {
  keptPlaces = null
  readingPlaces = null
}

export type AddressSort<T> = {
  on: boolean
  setOn: (on: boolean) => void
  /** The rows as the list draws them: as they came, or under their addresses with a band on each group's first row. */
  lines: SortedLine<T>[]
  /** The line over the sorted list, its counts marked as values. '' while the sort is off. */
  sentence: string
}

/**
 * `addressesOf` and `idOf` are read on every draw, so hand in functions that do not change: ones written at module
 * scope. `cap` is how many rows the list read and the most it reads, so the line says when the list was cut.
 */
export function useAddressSort<T>(args: {
  rows: ReadonlyArray<T>
  addressesOf: (row: T) => ReadonlyArray<string | null | undefined>
  idOf: (row: T) => string
  noun: BatchNoun
  cap?: { read: number; max: number } | null
}): AddressSort<T> {
  const { rows, addressesOf, idOf, noun } = args
  const capRead = args.cap?.read ?? 0
  const capMax = args.cap?.max ?? 0
  const [on, setOn] = useState(false)
  const [places, setPlaces] = useState<Places>(keptPlaces ?? NO_PLACES)
  useEffect(() => {
    if (!on) return
    let live = true
    void placesRead().then((read) => {
      if (live) setPlaces(read)
    })
    return () => {
      live = false
    }
  }, [on])
  return useMemo(() => {
    const groups = on ? groupByAddress(rows, addressesOf, places) : null
    return { on, setOn, lines: sortedLines(rows, idOf, groups), sentence: groups ? byAddressSentence(groups, noun, capMax > 0 ? { read: capRead, max: capMax } : null) : '' }
  }, [on, rows, addressesOf, idOf, places, noun, capRead, capMax])
}
