# Astra in ClickTooling

This branch is a local UI spike on top of the request-only rounds commit `e8cefe88af`. The separate entry point mounts the app’s Layout, Bids, Bid Board, Working board, robot lenses, Console and Dashboard Needs you component. The Dashboard route is limited to that card. Other pages, help, app setup and ordinary writes are outside the spike. The regular app reads the authenticated Astra workload. This separate preview supplies an offline provider.

## Try the handoff

1. On Bid Board, select the Astra line under ZZ Test Parkside Dental. Pick **Owner supplies**, then **Save answer**. The sheet should say **Queue position 1 of 4** while Northline Offices stays active.
2. Select **See Robot Board** and filter to **Queued**. Parkside should appear ahead of Elm Street Clinic. The last blocking answer wins the next place. Ordinary requests keep arrival order.
3. Use **Offline spike** at the bottom right, or the sliders next to Astra on a phone. Choose **Finish current step** and reopen the controls for **Simulate pickup**. Verify that Parkside resumes and Northline waits for review.
4. Reset and try **Needs you**. Check Cedar Market’s rows. Change the viewer to Lena Park for two questions on Summit Fitness. A partial answer keeps that bid blocked. Sam Lee can read statuses only.
5. Open Console as operator. Verify Stonebridge Retail’s old claim before requeueing. Compare a missed checker signal with a quiet worker. Stop rounds and confirm pending work stays queued. The operator cannot approve another person’s draft.
6. Try Oak Hill Studios for a new request, Willow Creek Library for a sealed bid and the plan replacement control for a frozen revision.

The board uses synthetic people, IDs and dates. Its activity, roles and worker events live only in this page. Reload to reset. The app client and auth module are replaced at build time. A content security policy blocks network connections. The server binds only to the loopback interface and serves one HTML document.

## Reproduce from this checkout

With the app dependencies installed, run these commands in the repo root.

```sh
node scripts/astra-gui/build.cjs
node scripts/astra-gui/preview.cjs
```

Open the loopback address printed by the preview. The standalone HTML also works directly. To exercise both browser engines and save Chromium previews, run the following from the repo root.

```sh
node --max-old-space-size=8192 node_modules/typescript/bin/tsc -p scripts/astra-gui/tsconfig.json
(cd .cache/astra-gui && node ../../scripts/astra-gui/test.cjs && node ../../scripts/astra-gui/test.cjs --webkit)
```

The browser tests use synthetic events at 390 and 1400 pixels and check layout at six additional widths. Browser simulation does not establish physical-device support.

## Connected rehearsal

The regular Bids page calls astra_fleet. The assigned estimator uses astra_bid on the existing robot sheet. A successful mutation refreshes the board. The worker asks astra_round for a claim. These use the same sequence and thread marker. Only answers currently reuse a thread. If other continuations are introduced, give priority an explicit event kind.

The separate browser test replaces the network with an in-memory PostgreSQL database and attaches the real Python checker over standard input. It renders a one-page practice PDF using Poppler. The test supplies scripted model output and login. It never calls an AI provider or an application server. Use a synthetic one-page PDF and an isolated output directory. With PGlite 0.3.7 available to Node and Playwright browsers installed, run from the repository root.

```sh
node scripts/astra-gui/test-priority.cjs
node scripts/astra-gui/build.cjs
node scripts/astra-gui/test-connected.cjs '.cache/astra-gui/ClickTooling Astra.html' "$practice_pdf"
node scripts/astra-gui/test-connected.cjs '.cache/astra-gui/ClickTooling Astra.html' "$practice_pdf" --webkit
```

The fixture covers an idle tick, an explicit request, an answer while another bid is active, a blocked second claim, a held bid, correct resume, unmatched rates and internal approval. The priority test also covers two answers and a duplicate receipt. The mock browser bindings for #integration are confined to this test entry point.

For real database permissions and triggers use [the full schema scenario](../../supabase/tests/astra/20_scenario.sql) on a disposable Supabase container after pgtest_migrate. This file creates test identities and rolls back. Never run it on a linked project.

## Attended live test

Follow the [operator guide](../astra/README.md). The connected pilot supports one question per turn, a fixture draft, cancellation and a fresh request after a hold. The richer offline prototype's simulated steps and edits stay in the prototype. Confirm a healthy idle check first. Use only synthetic test bids. A real model may draft directly when the scope is clear. Never manufacture a production answer to force a question.
