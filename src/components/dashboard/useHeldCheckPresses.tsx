import { useCallback, useState, type ReactNode } from 'react'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { useToastContext } from '../../contexts/ToastContext'
import type { BankCheck } from '../../lib/jobs/checkCleared'
import { HELD_CHECK_WORDS, holdDraftFromFit, type HeldCheckFacts, type HeldCheckOffer, type HeldCheckRow, type HeldCheckSaid, type HoldDraftLine } from '../../lib/jobs/heldCheck'
import { holdCheckForBills, letHeldCheckGo, pairHeldCheck } from '../../lib/jobs/heldCheckIo'
import { heldChecksChanged } from '../../lib/jobs/heldChecksShared'
import { formatErrorMessage } from '../../utils/errorHandling'
import HoldCheckWindow, { type HoldCheckWindowTarget } from './HoldCheckWindow'

/**
 * The presses of a held check, one copy for every door (punch list #437, piece 3): the Checks card inside Money in
 * and the line of Needs you press the same things. Hold a check for the bills it fits, open the hold, pair a
 * drawer check with its deposit, let a hold go behind its confirm. A press that lands tells every door to read
 * again (`heldChecksChanged`). The hold's window is mounted here, so a host draws `window` once.
 */
export type HeldCheckPressesOptions = {
  facts: HeldCheckFacts | null
  /** Told after a hold is made, ended or paired, so a screen that counts bills can read again. */
  onChanged?: () => void
  hold?: typeof holdCheckForBills
  letGo?: typeof letHeldCheckGo
  pair?: typeof pairHeldCheck
}

export function useHeldCheckPresses({ facts, onChanged, hold = holdCheckForBills, letGo = letHeldCheckGo, pair = pairHeldCheck }: HeldCheckPressesOptions) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [target, setTarget] = useState<HoldCheckWindowTarget | null>(null)
  const toast = useToastContext()
  const confirm = useConfirmDialog()

  /** One press: its id is busy meanwhile, a failure is said with its reason, and every door reads again after. */
  const act = useCallback(
    async (id: string, run: () => Promise<void>, done: string): Promise<boolean> => {
      setBusyId(id)
      try {
        await run()
        toast?.showToast(done, 'success')
        heldChecksChanged()
        onChanged?.()
        return true
      } catch (e: unknown) {
        toast?.showToast(formatErrorMessage(e, 'That could not be done.'), 'error')
        return false
      } finally {
        setBusyId(null)
      }
    },
    [toast, onChanged],
  )

  const holdLines = useCallback((check: BankCheck, lines: ReadonlyArray<HoldDraftLine>) => act(check.id, () => hold(check.id, lines), lines.length === 1 ? 'The check is held for its bill.' : `The check is held for its ${lines.length} bills.`), [act, hold])

  const askLetGo = useCallback(
    async (h: HeldCheckRow): Promise<boolean> => {
      if (!(await confirm({ title: HELD_CHECK_WORDS.letGoTitle, message: HELD_CHECK_WORDS.letGoBody, confirmLabel: HELD_CHECK_WORDS.letGoConfirm, cancelIsSafe: true }))) return false
      return act(h.id, () => letGo(h.id), 'The hold has ended.')
    },
    [act, confirm, letGo],
  )

  const holdFit = useCallback((o: HeldCheckOffer) => void holdLines(o.check, holdDraftFromFit(o.fit.fit)), [holdLines])
  /** The hold for a check nobody has held, its fit placed. Hand in an offer with no fit to open it with nothing placed. */
  const openHold = useCallback((o: HeldCheckOffer) => setTarget({ kind: 'new', check: o.check, bankPayer: facts?.bankPayer[o.check.id] ?? null, fit: o.fit.fit }), [facts])
  const openElse = useCallback((o: HeldCheckOffer) => openHold({ ...o, fit: { fit: null, ways: o.fit.ways } }), [openHold])
  const pairOffer = useCallback((o: HeldCheckOffer) => (o.drawerHold ? void act(o.check.id, () => pair(o.drawerHold!.id, o.check.id), 'The check has its deposit.') : undefined), [act, pair])
  const openSaid = useCallback((s: HeldCheckSaid) => setTarget({ kind: 'held', hold: s.hold, lines: s.lines, standing: s.standing }), [])
  const letGoSaid = useCallback((s: HeldCheckSaid) => void askLetGo(s.hold), [askLetGo])

  const window: ReactNode =
    target && facts ? (
      <HoldCheckWindow
        target={target}
        bills={facts.bills}
        jobLabel={facts.jobLabel}
        busy={busyId != null}
        onClose={() => setTarget(null)}
        onHold={async (check, lines) => {
          if (await holdLines(check, lines)) setTarget(null)
        }}
        onLetGo={async (h) => {
          if (await askLetGo(h)) setTarget(null)
        }}
      />
    ) : null

  return { busyId, holdFit, openHold, openElse, pairOffer, openSaid, letGoSaid, window }
}
