import { toldPersonWords, type ToldLine, type ToldLinePerson } from '../../lib/jobChanges/changeReceiptLines'
import { phoneContact } from '../../lib/phoneContact'
import { ValueSentence, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'
import { CHANGE_ORDER_DOOR_STYLE, changeOrderDoorThumb } from './changeOrderLooks'

/**
 * The office's line under a change (punch list #494, PR 3): how many of the job's people were told and when, and how
 * many have pressed **I saw it**. Under it, one line for each person who has not, with why their push may not have
 * reached them and the call beside the name. A person who still owes the job a paper was not told, and is named last.
 * The call is a `tel:` link, so it dials on a phone and hands the number to the desk's own caller.
 */
export function ChangeToldLine({ told, narrow, testId }: { told: ToldLine; narrow: boolean; testId?: string }) {
  const person = (p: ToldLinePerson) => {
    const phone = p.call ? phoneContact(p.phone) : null
    return (
      // The words wrap inside their own box, so the call stays beside the name on a narrow row.
      <div key={p.userId} data-told-person={p.userId} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ minWidth: 0 }}>
          <WorkedOutValue>{p.name}</WorkedOutValue> {toldPersonWords(p)}
        </span>
        {phone && p.call ? (
          <a href={phone.telHref} title={phone.display} style={{ ...CHANGE_ORDER_DOOR_STYLE, ...changeOrderDoorThumb(narrow, true), flex: 'none', whiteSpace: 'nowrap' }}>
            {p.call}
          </a>
        ) : null}
      </div>
    )
  }
  return (
    <div data-testid={testId} data-told-line="" style={{ marginTop: 3, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
      <div>
        <ValueSentence text={told.words} />
      </div>
      {told.notSeen.map(person)}
      {told.papersOwed.map(person)}
    </div>
  )
}
