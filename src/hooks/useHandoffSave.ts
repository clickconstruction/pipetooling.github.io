import { useRef, useState } from 'react'
import { writeHandoff } from '../lib/jobHandoff/io'
import type { Change } from '../lib/jobHandoff/model'
import { formatErrorMessage } from '../utils/errorHandling'

export type Save = (change: Change, request?: string) => Promise<boolean>
export function useHandoffSave(job: string, reload: () => void) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('')
  const sending = useRef(false)
  const save: Save = async (change, request) => {
    if (sending.current) return false
    sending.current = true
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await writeHandoff(job, change, request ?? crypto.randomUUID())
      setMessage(
        change.action === 'post'
          ? 'Posted to the job thread.'
          : change.action === 'save'
            ? 'Site access saved.'
            : change.action === 'remove'
              ? 'Site access removed.'
              : 'Estimator access updated.',
      )
      reload()
      return true
    } catch (e) {
      setError(
        change.action === 'save'
          ? 'Couldn’t confirm the save. Refresh and check Site access before trying again.'
          : formatErrorMessage(e),
      )
      return false
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  return { save, busy, error, message }
}
