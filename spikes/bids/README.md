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
