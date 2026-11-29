/**
 * A type `components/bids/RobotNeedsSheet.tsx` draws from, at home under `src/lib` so a hook can name it without
 * reading a component (punch list #434). The component exports it again.
 */

export type RobotOpenQuestion = {
  id: string
  question: string
  topic: string | null
  created_at: string
  /** v2.3210 tap labels + the robot's pick; absent on older rows. */
  choices?: unknown
  recommended?: string | null
  /** v2.3212: 'plans' = the robot needs a different plan set on this bid; absent → the text decides. */
  kind?: string | null
}
