import { I_SAW_IT, SAVING_I_SAW_IT, type HeldChangeLine } from '../../lib/jobChanges/changeReceiptLines'
import { ValueSentence } from '../valuesInPlace/ValuesInPlace'
import { PhoneRow } from './JobWindowPhoneSections'

/**
 * The changes held at the top of **What's happening** (punch list #494, PR 3): one row for each change on this job the
 * reader was told of and has not pressed **I saw it** on. The label is what happened, the answer is the words their
 * own push said, and the quiet line is when they were told, with the press at its end. A pressed change leaves the
 * rows and stays a line of the job's thread.
 */
export default function JobChangeHeldRows({ lines, savingId, onSawIt }: { lines: ReadonlyArray<HeldChangeLine>; savingId: string | null; onSawIt: (receiptId: string) => void }) {
  return (
    <>
      {lines.map((line) => {
        const saving = savingId === line.id
        return (
          <PhoneRow
            key={line.id}
            testId={`job-change-held-${line.id}`}
            label={line.label}
            value={line.words}
            sub={
              line.told || saving ? (
                <>
                  {line.told ? <ValueSentence text={line.told} /> : null}
                  {saving ? ` ${SAVING_I_SAW_IT}` : null}
                </>
              ) : undefined
            }
            // One press at a time: while one is being kept the others wait, and the row being kept says so.
            act={savingId ? null : I_SAW_IT}
            onAct={savingId ? undefined : () => onSawIt(line.id)}
          />
        )
      })}
    </>
  )
}
