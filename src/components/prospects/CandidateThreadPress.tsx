/**
 * **Open their thread** on a candidate's card (punch list #450, PR 9): the Hiring board's door to Messages, as a
 * prospect's card has had since v2.8778. It finds the candidate's contact, or makes it from the number and email on
 * the card, and opens their thread on Messages, where a text, an email or a logged call is kept on one line each.
 *
 * It is drawn for a holder of the Hiring board alone. A candidate's contact and lines read only to a dev and to a
 * holder of the board (`contacts_candidate_door`), so someone with a shared column could start a thread and not read
 * it. A candidate is kept off Follow up, the owner's call of 2026-10-13: the thread opens from the card.
 */
import { useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToastContext } from '../../contexts/ToastContext'
import { openCandidateThread } from '../../lib/hiring/candidateThreadIo'
import { THREAD_DOOR, threadHref } from '../../lib/prospects/threadDoor'
import { formatErrorMessage } from '../../utils/errorHandling'

export function CandidateThreadPress({ candidateId, style }: { candidateId: string; style: CSSProperties }) {
  const navigate = useNavigate()
  const { showToast } = useToastContext()
  const [opening, setOpening] = useState(false)

  const open = async () => {
    if (opening) return
    setOpening(true)
    try {
      navigate(threadHref(await openCandidateThread(candidateId)))
    } catch (e) {
      showToast(formatErrorMessage(e, THREAD_DOOR.failed), 'error')
      setOpening(false)
    }
  }

  return (
    <button type="button" data-candidate-thread onClick={() => void open()} aria-disabled={opening} title={THREAD_DOOR.title} style={style}>
      {opening ? THREAD_DOOR.opening : THREAD_DOOR.label}
    </button>
  )
}
