import { useJobRetainage } from '../../hooks/useJobRetainage'
import { useToastContext } from '../../contexts/ToastContext'
import { retainageInsideClaim } from '../../lib/jobs/lienNoticeDraft'
import {
  LIEN_RETAINAGE_FROM_APPLICATION,
  LIEN_RETAINAGE_HELD_HINT,
  LIEN_RETAINAGE_VALUE_LABELS,
  lienRetainageHeldPatch,
  lienRetainageHeldSavedWords,
  lienRetainageHeldText,
  lienRetainageHeldValue,
} from '../../lib/jobs/lienRetainageFacts'
import { saveLienContractFacts } from '../../lib/jobs/lienRetainageFactsIo'
import { Money } from '../Money'
import { ChangeableValue, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

type Props = {
  jobId: string
  claim: number
  held: number | null
  office: boolean
  busy: boolean
  gcName?: string | null
  onSaved: () => void
}

// A monthly notice can include less than the job holds. Only the full job amount is editable.
// The parent keys this component by job so a change of job drops the draft and source read.
export function NoticeRetainage({ jobId, claim, held, office, busy, gcName, onSaved }: Props) {
  const { retainage, loading, error, reload } = useJobRetainage(office ? jobId : null)
  const { showToast } = useToastContext()
  const included = retainageInsideClaim(claim, held)
  if (!office && !included) return null
  const fromApplication = retainage?.figure?.source === 'pay_application'
  const amount = fromApplication ? retainage?.figure?.amount ?? held : held
  return (
    <div data-lien-claim-retainage={included ? 'yes' : held == null ? 'unset' : 'none'}>
      {included > 0 ? (
        <div>Includes <WorkedOutValue><Money amount={included} /></WorkedOutValue> unpaid retainage {gcName ? <WorkedOutValue>{gcName}</WorkedOutValue> : 'the GC'} holds — named on the form.</div>
      ) : null}
      {office ? (
        <div>
          Retainage held on the job{' '}
          <ChangeableValue
            label={LIEN_RETAINAGE_VALUE_LABELS.held}
            text={lienRetainageHeldText(amount)}
            type="number"
            value={lienRetainageHeldValue(amount)}
            min="0"
            hint={LIEN_RETAINAGE_HELD_HINT}
            locked={fromApplication ? LIEN_RETAINAGE_FROM_APPLICATION : undefined}
            off={busy || loading || !retainage || !!error}
            preview={(draft) => draft.trim() && Number.isFinite(Number(draft)) && Number(draft) >= 0
              ? <>Included in this claim <Money amount={retainageInsideClaim(claim, Number(draft))} /></> : null}
            onKeep={async (draft) => {
              const value = Number(draft)
              await saveLienContractFacts(jobId, lienRetainageHeldPatch(value))
              showToast(lienRetainageHeldSavedWords(value), 'success')
              onSaved()
              reload()
            }}
          />
          {error ? <span role="alert"> {error} <button type="button" onClick={reload}>Try again</button></span> : null}
        </div>
      ) : null}
    </div>
  )
}
