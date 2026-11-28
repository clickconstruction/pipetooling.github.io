import { useCallback, useEffect, useRef, useState } from 'react'
import { useConfirmDialog } from '../contexts/ConfirmDialogContext'
import { leaveSecretConfirm, leavesSecretDevelopment } from '../lib/addresses/leaveSecretSite'
import { readSecretDevelopmentIds } from '../lib/addresses/secretDevelopmentsIo'

const NONE: ReadonlySet<string> = new Set()

/**
 * The job form's **Development** pick, with one question in front of it (punch list #439): taking a saved job out of
 * a development whose secrecy is on opens the job to everyone at once, so the form asks first. It hands back the
 * setter to give the pick. Every other change goes straight through.
 *
 * `enabled` is a saved job, opened by someone who may read a site's secrecy. The developments that are on are read
 * once when it turns true. A read that fails asks nothing: the question is a help, and it never holds a save.
 */
export function useLeaveSecretDevelopment({
  enabled,
  developmentId,
  setDevelopmentId,
  developments,
  read = readSecretDevelopmentIds,
}: {
  enabled: boolean
  developmentId: string | null
  setDevelopmentId: (next: string | null) => void
  developments: ReadonlyArray<{ id: string; name?: string | null }>
  read?: () => Promise<Set<string>>
}): (next: string | null) => void {
  const confirmDialog = useConfirmDialog()
  const [secretIds, setSecretIds] = useState<ReadonlySet<string>>(NONE)
  useEffect(() => {
    if (!enabled) {
      setSecretIds(NONE)
      return
    }
    let live = true
    read().then(
      (ids) => live && setSecretIds(ids),
      () => live && setSecretIds(NONE),
    )
    return () => {
      live = false
    }
  }, [enabled, read])

  // The newest of each, so the setter handed out keeps one identity while the form types.
  const now = useRef({ enabled, developmentId, secretIds, developments, setDevelopmentId })
  now.current = { enabled, developmentId, secretIds, developments, setDevelopmentId }
  const asking = useRef(false)

  return useCallback(
    (next: string | null) => {
      const s = now.current
      if (!leavesSecretDevelopment({ saved: s.enabled, from: s.developmentId, to: next, secretIds: s.secretIds })) {
        s.setDevelopmentId(next)
        return
      }
      // One question at a time: a second change while it is up is dropped, and the pick keeps the saved development.
      if (asking.current) return
      asking.current = true
      const name = s.developments.find((d) => d.id === s.developmentId)?.name
      void confirmDialog(leaveSecretConfirm(name)).then((yes) => {
        asking.current = false
        if (yes) now.current.setDevelopmentId(next)
      })
    },
    [confirmDialog],
  )
}
