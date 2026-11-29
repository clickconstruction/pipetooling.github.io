/**
 * A type `components/jobs/PickWinningGcModal.tsx` draws from, at home under `src/lib` so a hook can name it without
 * reading a component (punch list #434). The component exports it again.
 */

export type WinningGcOption = {
  /** GcPacket.key ('' = own GC, 'shared:<cid>' = shared-letter recipient). */
  key: string
  customerId: string | null
  name: string
  sentOn: string | null
  value: number | null
  outcome: string | null
  sharedLetter: boolean
}
