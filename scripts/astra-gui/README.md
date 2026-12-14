# Astra in ClickTooling

This branch is a local UI spike on top of the request-only rounds commit `e8cefe88af`. The separate entry point mounts the app’s Layout, Bids, Bid Board, Working board, robot lenses, Console and Dashboard Needs you component. The Dashboard route is limited to that card. Other pages, help, app setup and ordinary writes are outside the spike. The default app has no spike provider.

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

## Queue contract

The base rounds function selects ordinary arrival order. The rollback-only experiment in `priority.sql` replaces that selection inside a disposable transaction, then rolls it back before running the original SQL scenarios. A queued request with an existing thread is a resume in this version of the checker. Newest resume goes first, followed by fresh requests in arrival order. The existing single-worker check remains in place. The experiment covers two answers, a duplicate, an occupied worker, exact thread identity and two ordinary requests. It is not a deployable migration. Future resume reasons will need an explicit event kind.

Run `bash scripts/astra-gui/test-priority.sh` on a host with server utilities and available shared memory. The in-memory fallback is `node scripts/astra-gui/test-priority.cjs` with PGlite 0.3.7 on the Node module path. No application database is used. The minimal fixture stubs app-wide policies, so full schema and role testing is still required.

## Attended live test

The UI can be tried now. A connected fleet test still needs the following work.

- Port answer priority into a reviewed database change and update the existing arrival-order expectation. Test on the full schema with the original checker and with the UI reading the same queue order.
- Provide a scoped fleet read with last checker contact, worker signal, last accepted save, queue rank, revision and owner. Keep the estimator response private and expose only permitted summaries. Use the server to enforce user permissions and stale-event rejection. The current owner-only bid read cannot provide the team board.
- Connect the per-bid controls to the existing request, answer, approve and cancel operations. Decide how to handle the demonstrated fixture edits, operator retry and revision acknowledgement. The checker pilot covers fixture counts, one question per turn and internal review. The spike also illustrates takeoff, alternate modes and richer review. Keep those paths off until supported. Do not expose blind pricing through the fleet response.
- Follow the [operator guide](../astra/README.md) for deployment and the dedicated test seat. Confirm the intended workspace and account are approved. Run one supervised check with an assigned ZZ Test plumbing bid, Beside me and a synthetic PDF of at most 16 pages and 12 MB. Use a second bid to prove that answering the first does not interrupt an active turn. Verify one resume on the correct thread, no idle model turn, no stale writes and no customer sends before considering unattended use.

This spike does not provision a credential, run a model, enable a scheduler, modify the rounds branch or deploy anything.
