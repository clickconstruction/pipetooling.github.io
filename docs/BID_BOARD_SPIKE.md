# Bid Board two-view spike

Local branch `codex/bid-board-spike`. No migration, release, or shared decision store.

## Try the same bid two ways

In Bids → Bid Board, compare **Classic** and **Team board**. Classic is the initial view. The switch remembers the preference for this account in this browser. An incoming highlighted bid opens in Classic so the existing scroll and highlight still work. The switch is for the human board with pricing and Followup access. Search, trade, development, and marked filters apply before either view. Search stays within the selected list. Choose Pipeline to search every status.

The companion offline HTML uses the board component and eight fictional projects fixed to December 14, 2026. External actions, documents and service reads are simulated. The connected app still has its ordinary live actions. Use the offline copy to experiment.

| Try this in the offline copy | What to check |
| --- | --- |
| Compare Classic to Pipeline | Four unsent plus four pending. All eight in Pipeline, five in Worklist including the partially sent Cottonwood Hall. Moss Creek School stays in Pipeline. |
| Open Bluebird Market → Go/no-go | Check the scope, choose Go and see Assign estimator. Pass removes it from this personal Worklist. Reconsider in Pipeline restores it. Classic stays unchanged. |
| On Cedar Bend Clinic, use Preview, then Set next step | Check P101 and P102. Enter Eli, copper quote and December 14. The 10 AM deadline and Price step remain. Switch to Classic and back, then resolve the wait in Waiting. |
| Check Cottonwood Hall | Summit still needs a letter. The bid appears once in the due group and contributes $94,250 once. |
| Group by person | Estimators carry outgoing work. Account managers carry calls and other work. The person filter includes either role. |
| Mark a row, search for a bid, expand a project, then check a narrow screen | Look for missing context, especially whether the two-line staff display and fixed file slots are easy to use. |

## Where the views differ

- **Classic** retains the original status sections, map, robot filters, per-GC detail, status-specific tools, and loss review. Return here for their complete controls.
- **Team board** groups one row per project. Worklist contains active unsent projects plus projects with an outstanding separate letter for another GC. Past due starts folded if there are upcoming bids. Go/no-go and Waiting are subsets. Calls belong in the existing Followup tab. Won projects stay in Pipeline. Pipeline is the full filtered set including later follow-ups and historical results. Amounts reuse Classic's bid or agreed amount. Missing or nonpositive values are counted separately. A mixed group total is the sum of its displayed amounts, never a revenue forecast.
- **Next step** comes from the current estimating flow, outstanding GC packets and a price check before a late-stage unpriced estimate advances. Go/no-go is a suggestion when loaded facts show no completed estimating steps beyond Drive. An existing estimate outside the app may change that judgment. Opening a step uses the app's existing destinations. A job with no direct action opens project details.
- **Estimating shortcuts** share Classic’s five tabs, bid preview, unread indicator and editor. The green and blue strip shows the original recorded flow. A separate violet strip appears directly below it when the robot reports progress. Completed steps are solid violet, the current step is lighter, and remaining steps are gray. The human and robot steps are different, so the segment counts differ. The robot’s status, GC details, scoring flags, development and permit chips remain in the project column.
- **Files** use Classic’s fixed photo, folder, plans, CountTooling and submission slots, including the job pair where available. A plus on a missing link opens Files at the relevant row. On desktop, the top line groups photos, the folder and Preview. The second line contains the plans, CountTooling and submission PDF. Additional job links follow when applicable. Amount and due date share one column. Staff and contact share another. Next step can wrap without clipping a wait or displacing a shortcut.
- **Plans** tries a likely plumbing sheet using the main set's indexed titles and sheet numbers. The sheet is a suggestion. Verify revision and scope. The index, main set and additional sets remain accessible. No new classification service.
- **Personal decisions** live in browser storage by account and bid, only applying to their recorded stage. They have no audit history, synchronization, alerts or effect on official outcomes. The existing evaluation checklist is still temporary. Normal app actions such as marks, reading notes, editing bids or recording contact retain their ordinary effects.

## Questions before any rollout

1. Should a wait be visible to everyone, and who owns the check-back? Should it belong to one GC, or the whole bid? The spike uses a project-level reminder. The existing call queue remains the reference for per-GC contact history and promises.
2. Should Pass need approval, a reason or an expiration? Should it ever change the shared worklist?
3. Check representative large trades, missing plans, multiple revisions, stale assignments, team marks, won handoffs and the Classic-only tools with each role. Confirm which need to come forward before changing any defaults.

## Local verification

Run `npm run typecheck` and `npm test -- src/lib/bids/teamBoard.test.ts src/lib/bids/bidFlow.test.ts src/lib/bids/bidNextFollowup.test.ts src/components/bids/BidPlansPanel.render.test.tsx src/pages/Bids.render.test.tsx src/pages/Bids.followupDoors.render.test.tsx src/components/bids/BidRobotLine.render.test.tsx src/components/bids/RobotLineView.render.test.tsx src/lib/bids/bidBoardLinkSlots.test.ts`. The live comparison checked the rendered Plumbing list and visible controls without changing bids. The offline browser harness exercised navigation, waiting, the robot strip, sample drawings and responsive layouts. Real document retrieval, editing and notifications were outside the comparison.
