import { useEffect, useMemo, useState } from 'react'
import { NO_PLACES, addressesByThing, byAddressSentence, groupByAddress, placesOf, sortedLines, thingAddresses, type AddressGroup, type Places, type SortedLine, type ThingRef } from '../lib/addresses/byAddress'
import { readAnswers } from '../lib/addresses/placeAnswersIo'
import type { BatchNoun } from '../lib/batchWords'
import { formatErrorMessage } from '../utils/errorHandling'
import { readAddresses } from './useAddressesOnFile'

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

/** The words when the addresses on file could not be read: a list whose rows hang off jobs and bids cannot be sorted without them. */
export const ADDRESS_SORT_FAILED = 'Couldn’t read the addresses on file'

export type AddressSort<T> = {
  on: boolean
  setOn: (on: boolean) => void
  /** The rows as the list draws them: as they came, or under their addresses with a band on each group's first row. */
  lines: SortedLine<T>[]
  /** The line over the sorted list, its counts marked as values. '' while the sort is off. */
  sentence: string
  /** The groups while the list is sorted, for a list that draws its own bands. Null while it is not. */
  groups: AddressGroup<T>[] | null
  /** Why the list could not be sorted: the addresses on file did not read. The rows stand as they came. Null otherwise. */
  failure: string | null
}

/**
 * `addressesOf` and `idOf` are read on every draw, so hand in functions that do not change: ones written at module
 * scope. `cap` is how many rows the list read and the most it reads, so the line says when the list was cut.
 *
 * A list whose rows keep no address, as photos, painted maps and sent copies do, hands in `thingsOf` in place of
 * `addressesOf`: the jobs and bids a row hangs off. Their addresses are read once the sort is turned on, and the list
 * stands as it came until they land. A read that fails says why, and the list is left unsorted: with no addresses in
 * hand every row would read *No address*, which would be false.
 */
export function useAddressSort<T>(args: {
  rows: ReadonlyArray<T>
  addressesOf?: (row: T) => ReadonlyArray<string | null | undefined>
  thingsOf?: (row: T) => ReadonlyArray<ThingRef>
  idOf: (row: T) => string
  noun: BatchNoun
  cap?: { read: number; max: number } | null
}): AddressSort<T> {
  const { rows, addressesOf, thingsOf, idOf, noun } = args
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
  // The addresses of the jobs and bids the rows hang off, read when the sort is first turned on.
  const needsThings = thingsOf != null
  const [byThing, setByThing] = useState<Map<string, string> | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  useEffect(() => {
    if (!on || !needsThings) return
    let live = true
    setFailure(null)
    readAddresses().then(
      (read) => {
        if (live) setByThing(addressesByThing(read.rows))
      },
      (e: unknown) => {
        if (live) setFailure(formatErrorMessage(e, ADDRESS_SORT_FAILED))
      },
    )
    return () => {
      live = false
    }
  }, [on, needsThings])
  return useMemo(() => {
    const where = thingsOf ? (byThing ? (row: T) => thingAddresses(thingsOf(row), byThing) : null) : (addressesOf ?? null)
    const groups = on && where ? groupByAddress(rows, where, places) : null
    return {
      on,
      setOn,
      lines: sortedLines(rows, idOf, groups),
      sentence: groups ? byAddressSentence(groups, noun, capMax > 0 ? { read: capRead, max: capMax } : null) : '',
      groups,
      failure: on && thingsOf ? failure : null,
    }
  }, [on, rows, addressesOf, thingsOf, byThing, failure, idOf, places, noun, capRead, capMax])
}
