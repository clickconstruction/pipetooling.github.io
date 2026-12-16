# Bid board spike

Build the sample workspace from the repository root with `node spikes/bids/human/build.mjs`. Repeat that command after editing the Human fixture or app pages. Start the preview with `node_modules/.bin/vite spikes/bids --host 127.0.0.1 --port 5186`. It uses the app's theme and has no production entry point. Human opens the repository’s Bids and GC pages with a fictional estimator, a local read-only data adapter and no production connection. It defaults to the Trade Bid Board on first launch. Tabs and filters stay open across mode switches until invitation details change. All bids, drawings, prices and proposals are fictional. There is no backend, analytics, actual AI, upload or delivery.

In AI mode, try New bid → Use sample invitation → Review intake. Select the new row after each decision to follow that bid, or stay with the next review in deadline order. Finish this step skips the timer. Revise reopens a stage and discards the later decisions on that bid. Undo restores the most recent decision or revision. Reset demo restores all five samples.

The browser saves the sample board locally. Timers run only in a visible AI view with the dialog closed. The initial tasks take 36 and 60 seconds. Each subsequent stage takes eight seconds. The demo intentionally reuses the same plan and pricing scenario across projects so alternate decisions can be compared.

From the repository root, check the spike separately with these commands.

```sh
node_modules/.bin/tsc -p spikes/bids
node_modules/.bin/eslint 'spikes/bids/*.{ts,tsx}' 'spikes/bids/human/*.ts'
node_modules/.bin/vitest run --root spikes/bids
node_modules/.bin/vite build spikes/bids --base ./
```

Before any release, decide how the stage and review states map to authorized bid records, how to hand off to the existing Human workspace, and which actions need persisted estimator approval. The spike has no migration or release version.

## Read-only snapshot preview

The dedicated local snapshot host on 127.0.0.1 port 5194 opens the AI board with a separate read-only data model. It serves the same standalone shell and answers a same-origin POST to /current-bids with the Snapshot projection from current.ts. The host keeps the snapshot in memory and returns no-store responses. Its one-time data reader runs separately from the UI. The standard demo and offline file have no snapshot data or account connection.

The preview covers unsent, unarchived Plumbing bids on the people board. Exclude terminal outcomes, adopted bids, robot copies and ZZ test jobs. An estimator question on a linked robot copy belongs to its source bid. The date groups use the Central date of the read. Checkmarks show plan links, recorded counts, takeoff lines, pricing assignments or a positive value, and proposal rooms. They do not establish approval, completion, or an active robot run. The real rows never enter the demo timer, editable inspector, Human sample fixture, or saved browser state.
