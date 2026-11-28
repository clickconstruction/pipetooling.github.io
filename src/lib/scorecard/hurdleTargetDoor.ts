/**
 * The Scores tab's line that says where the target is set (v2.8781). The target lives in the Pricing rules window,
 * which the tab's link opens by its address (`HURDLE_TARGET_HREF`). The Bid Board has no press for the window since
 * v2.8781, so the line names the window and not the board.
 *
 * These words are here, and not in `hurdle.ts`, because the edge functions carry a copy of `hurdle.ts`
 * (`supabase/functions/_shared/gcKernels`). A change of words there would ask for a redeploy.
 * `HURDLE_TARGET_WORDS.setOnBoard` and `boardDoor` in that file are no longer read by a screen.
 */
export const HURDLE_TARGET_DOOR_WORDS = {
  setIn: 'The owner sets the target in Pricing rules.',
  door: 'Open Pricing rules',
} as const
