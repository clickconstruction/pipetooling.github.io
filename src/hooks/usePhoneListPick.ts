import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/**
 * The picked row of a list that stands beside its detail at a desk and gives way to it on a phone (punch list #516).
 *
 * On a phone the pick is a step of the browser's history, so the phone's own Back, a swipe included, comes back to
 * the list instead of leaving the page. It rides in the history's state and not in the address, so no id of a person
 * shows there and another tab of the same page opens on its own list. A desk keeps the pick in the component, as it
 * did, and adds no step. Coming back to the list puts the page where it was.
 */
export function usePhoneListPick(narrow: boolean, stateKey: string): { picked: string | null; pick: (key: string | null) => void } {
  const location = useLocation()
  const navigate = useNavigate()
  const [deskPick, setDeskPick] = useState<string | null>(null)
  const held = (location.state as Record<string, unknown> | null)?.[stateKey]
  const phonePick = typeof held === 'string' ? held : null
  const picked = narrow ? phonePick : deskPick

  const listScroll = useRef(0)
  const drawn = useRef(picked)
  useLayoutEffect(() => {
    if (drawn.current === picked) return
    drawn.current = picked
    if (narrow) window.scrollTo(0, picked == null ? listScroll.current : 0)
  }, [picked, narrow])

  const pick = useCallback(
    (key: string | null) => {
      setDeskPick(key)
      if (!narrow) return
      if (key == null) {
        if (phonePick != null) navigate(-1)
        return
      }
      listScroll.current = window.scrollY
      navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { state: { ...(location.state as object | null), [stateKey]: key } })
    },
    [narrow, phonePick, navigate, location, stateKey],
  )
  return { picked, pick }
}
