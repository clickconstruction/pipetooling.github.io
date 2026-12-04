import { useCallback, useEffect, useRef, useState } from 'react'
import {
  TYPED_WORDS_WAIT_MS,
  bringBack,
  forgetLive,
  forgetPaper,
  keepLive,
  putAside,
  readTypedWordsStore,
  writeTypedWordsStore,
  type TypedWords,
  type TypedWordsStorage,
  type TypedWordsStore,
} from '../../lib/contracts/typedWords'

/** A form's words as it hands them over: the time they are kept is the write's own. */
export type TypedWordsNow = Omit<TypedWords, 'keptAt'>

/** This computer's own store, or none: a browser can refuse the name itself. */
function computerStore(): TypedWordsStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export type LibraryTypedWords = {
  /** False with nobody signed in: nothing is kept, and the form says nothing about keeping. */
  signedIn: boolean
  /** What is kept for the person, as last read or written here. */
  store: TypedWordsStore
  /** True when this computer refused the last write: the form says so, since the words are not kept. */
  refused: boolean
  /** Reads the computer's store afresh: the press that opens a form reads what another tab may have kept since. */
  read: () => TypedWordsStore
  /** Keeps a form's words, at most once in `TYPED_WORDS_WAIT_MS`. */
  keepSoon: (paperId: string, words: TypedWordsNow) => void
  /** Writes what is waiting, now: the form is being left. */
  flush: () => void
  forgetLive: (paperId: string) => void
  forgetPaper: (paperId: string) => void
  putAside: (paperId: string, words: TypedWordsNow) => void
  /** Brings the set put aside back and hands it over. `formWords` are a form's own unsaved words, put aside in turn. */
  bringBack: (paperId: string, formWords: TypedWordsNow | null) => TypedWords | null
}

/**
 * The words typed into a library paper's Edit form, kept on this computer (punch list #459, step 5). The form hands
 * its words over as they change and this writes them, by person and by paper, at most once a second, and at once
 * when the page is hidden or closed or the form is left. With nobody signed in it keeps nothing.
 *
 * Every write reads the computer's store first, so two tabs each keep their own paper and neither takes the other's.
 */
export function useLibraryTypedWords(userId: string | null, open: boolean): LibraryTypedWords {
  const [store, setStore] = useState<TypedWordsStore>({})
  const [refused, setRefused] = useState(false)
  /** The words waiting for their write, with the person they are kept for. */
  const waiting = useRef<{ userId: string; paperId: string; words: TypedWordsNow } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** The person whose store the draw shows. A write for someone signed in before does not redraw this person's. */
  const shown = useRef<string | null>(userId)
  useEffect(() => {
    shown.current = userId
  }, [userId])

  const change = useCallback((forUser: string, alter: (held: TypedWordsStore) => TypedWordsStore): TypedWordsStore => {
    const computer = computerStore()
    const held = readTypedWordsStore(computer, forUser, Date.now())
    const next = alter(held)
    if (next !== held) setRefused(!writeTypedWordsStore(computer, forUser, next))
    if (shown.current === forUser) setStore(next)
    return next
  }, [])

  const stopWaiting = useCallback((paperId?: string) => {
    if (paperId != null && waiting.current?.paperId !== paperId) return
    waiting.current = null
    if (timer.current != null) {
      clearTimeout(timer.current)
      timer.current = null
    }
  }, [])

  const flush = useCallback(() => {
    const held = waiting.current
    stopWaiting()
    if (!held) return
    change(held.userId, (s) => keepLive(s, held.paperId, { ...held.words, keptAt: new Date().toISOString() }))
  }, [change, stopWaiting])

  const keepSoon = useCallback(
    (paperId: string, words: TypedWordsNow) => {
      if (!userId) return
      // Another paper's words still waiting are written first: one set waits at a time.
      if (waiting.current && (waiting.current.paperId !== paperId || waiting.current.userId !== userId)) flush()
      waiting.current = { userId, paperId, words }
      if (timer.current == null) timer.current = setTimeout(flush, TYPED_WORDS_WAIT_MS)
    },
    [userId, flush],
  )

  const read = useCallback((): TypedWordsStore => {
    if (!userId) return {}
    const held = readTypedWordsStore(computerStore(), userId, Date.now())
    setStore(held)
    return held
  }, [userId])

  const forget = useCallback(
    (paperId: string) => {
      stopWaiting(paperId)
      if (userId) change(userId, (s) => forgetLive(s, paperId))
    },
    [userId, change, stopWaiting],
  )
  const forgetWhole = useCallback(
    (paperId: string) => {
      stopWaiting(paperId)
      if (userId) change(userId, (s) => forgetPaper(s, paperId))
    },
    [userId, change, stopWaiting],
  )
  const aside = useCallback(
    (paperId: string, words: TypedWordsNow) => {
      stopWaiting(paperId)
      if (!userId) return
      const now = new Date().toISOString()
      change(userId, (s) => putAside(s, paperId, { ...words, keptAt: s[paperId]?.live?.keptAt ?? now }, now))
    },
    [userId, change, stopWaiting],
  )
  const back = useCallback(
    (paperId: string, formWords: TypedWordsNow | null): TypedWords | null => {
      stopWaiting(paperId)
      if (!userId) return null
      const now = new Date().toISOString()
      let words: TypedWords | null = null
      change(userId, (s) => {
        const brought = bringBack(s, paperId, formWords ? { ...formWords, keptAt: s[paperId]?.live?.keptAt ?? now } : null, now)
        words = brought.words
        return brought.store
      })
      return words
    },
    [userId, change, stopWaiting],
  )

  // Read as the window opens and when the person changes. A closed window shows nothing.
  useEffect(() => {
    setStore(open && userId ? readTypedWordsStore(computerStore(), userId, Date.now()) : {})
    setRefused(false)
  }, [open, userId])

  // A page hidden or closed never reaches a form's own leaving: what waits is written then.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHide)
      flush()
    }
  }, [flush])

  return { signedIn: userId != null, store, refused, read, keepSoon, flush, forgetLive: forget, forgetPaper: forgetWhole, putAside: aside, bringBack: back }
}
