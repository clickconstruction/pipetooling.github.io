import { useId, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useToastContext } from '../../contexts/ToastContext'
import { usePayCalendarModal } from '../../contexts/PayCalendarModalContext'
import { isStagesOfficeRole } from '../../lib/jobs/stagesRoleGates'
import { PAY_TERMS_NOT_A_CALENDAR_NOTE, PAY_TERMS_SET_NOTE, draftPayTermsFromWords, type DraftPayTerms } from '../../lib/jobs/draftPayTerms'
import { loadJobAndPayerForBid } from '../../lib/jobs/draftPayTermsIo'

// Teams Inbox supplies the close callback. Other inboxes leave closure to the person adding the note.
const btn = { padding: '0.35rem 0.75rem', background: 'var(--surface)', borderRadius: 4, cursor: 'pointer', fontSize: '0.875rem', fontWeight: 600, flexShrink: 0, fontFamily: 'inherit' } as const

export default function PayTermsRequestActions({
  requestId,
  bidId,
  terms,
  from,
  role,
  onCloseRequestWithNote,
}: {
  requestId: string
  bidId: string
  terms: DraftPayTerms
  from: string | null
  role: string | null | undefined
  onCloseRequestWithNote?: (requestId: string, note: string) => Promise<void> | void
}) {
  const guidanceId = useId()
  const opener = usePayCalendarModal()
  const { showToast } = useToastContext()
  const [busy, setBusy] = useState(false)
  if (!opener || !isStagesOfficeRole(role)) return null

  const open = async () => {
    if (busy) return
    setBusy(true)
    try {
      const found = await loadJobAndPayerForBid(supabase, bidId)
      if (!found) {
        showToast('This bid has no job that names who to bill yet. Open the job first, then set its pay calendar.', 'info')
        return
      }
      opener.openPayCalendar(found.payer, {
        job: found.job,
        initial: { calendar: terms.calendar, scope: terms.scope, from: draftPayTermsFromWords(from).replace(/draft$/, 'read') },
        onSaved: () => void onCloseRequestWithNote?.(requestId, PAY_TERMS_SET_NOTE),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        data-testid="pay-terms-request-open"
        onClick={(e) => {
          e.stopPropagation()
          void open()
        }}
        disabled={busy}
        aria-describedby={guidanceId}
        title="Open this job’s pay calendar with the proposed terms."
        style={{ ...btn, border: '1px solid var(--border-blue)', color: 'var(--text-link)' }}
      >
        Open the pay calendar
      </button>
      {onCloseRequestWithNote ? (
        <button
          type="button"
          data-testid="pay-terms-request-not"
          onClick={(e) => {
            e.stopPropagation()
            void onCloseRequestWithNote(requestId, PAY_TERMS_NOT_A_CALENDAR_NOTE)
          }}
          title="Try to add a note and close this request without setting a calendar."
          style={{ ...btn, border: '1px solid var(--border-strong)', color: 'var(--text-700)', fontWeight: 500 }}
        >
          Not a calendar payer
        </button>
      ) : null}
      <span id={guidanceId} style={{ width: '100%', fontSize: '0.8125rem', lineHeight: 1.4, color: 'var(--text-700)' }}>
        {onCloseRequestWithNote
          ? 'After you save, Dispatch tries to add a note and close this request.'
          : 'Saving leaves this request open. Expand it, enter a note, then choose Add & Close.'}
      </span>
    </>
  )
}
