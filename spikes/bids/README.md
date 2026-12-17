# Bid board spike

Build the sample workspace from the repository root with `node spikes/bids/human/build.mjs`. Repeat that command after editing the Human fixture or app pages. Start the preview with `node_modules/.bin/vite spikes/bids --host 127.0.0.1 --port 5186`. It uses the app's theme and has no production entry point. Human opens the repository’s Bids and GC pages with a fictional estimator, a local read-only data adapter and no production connection. It defaults to the Trade Bid Board on first launch. Tabs and filters stay open across mode switches until invitation details change. All bids, drawings, prices and proposals are fictional. There is no backend, analytics, actual AI, upload or delivery.

The Human / AI mode switch sits on the right of the second Bids header row, below New Bid. In the snapshot, which has no New Bid action, it sits on the right of the filter row. The Human view always uses samples.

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

The dedicated local snapshot host on 127.0.0.1 port 5198 (5196 and 5194 for earlier snapshots) opens the AI board with a separate read-only data model. It serves the same standalone shell and answers a same-origin POST to /current-bids with the Snapshot projection from current.ts. The host keeps the snapshot in memory and returns no-store responses. Its separate signed-in reader loads the snapshot once and handles drawing requests on demand. The standard demo and offline file have no snapshot data or account connection.

The preview covers unsent, unarchived Plumbing bids on the people board. Exclude terminal outcomes, adopted bids, robot copies and ZZ test jobs. An estimator question on a linked robot copy belongs to its source bid. The date groups use the Central date of the read. Checkmarks show plan links, recorded counts, takeoff lines, pricing assignments or a positive value, and proposal rooms. They do not establish approval, completion, or an active robot run. The real rows never enter the demo timer, simulated approvals, Human sample fixture, or saved browser state.

## Full-screen Bids tabs

Select Plans, Counts, Takeoffs, Labor, Pricing or Cover Letter on a row or in the detail panel. Labor and Cover Letter have shortcut icons. The original five progress signals are unchanged. Labor starts from fixture counts and Cover Letter uses available price books. Neither saved hours nor saved letter text are included in the snapshot. The dialog shows only that bid’s selected native tab and its version controls. Human mode retains the complete Bids page. Select the blue tab name to switch between Plans and all nine native bid details, including Submittals, RFI, Change Order and Lien Release. The menu updates the existing bid view in place. Arrow keys move the focus, Enter selects and Escape dismisses the menu. Following a contextual link such as Open Labor from Pricing gives a link back to the last tab chosen directly. Back to board, the close button or Escape returns to the board. Escape in a count field first cancels that edit. The Takeoffs view choice lasts until reload.

The standalone sample and snapshot host both use the isolated workspace bundle. Rebuild it after changing the source tabs. The preview build applies `human/focusedTab.mjs` to omit the navigation and redundant close buttons in the dialog only. Check those guards when the source layout changes. Verify that Human still has both navigation rows and each dialog opens without either row. The frame receives a local client scoped to one bid, with temporary IDs. The first opening chooses a version containing data for that tab when available. Team and linked Astra copies appear as separate versions. Local edits and added versions survive closing and reopening the same bid in this board. Discard edits restores the original snapshot across all versions of that bid. Reload clears all local work. Board progress continues to show the original snapshot.

The UI uses the repository's native controls. The preview client reproduces a subset of database behavior for counts, takeoff parts, price entries, assignments, overrides, versions, labor rates and hours, letter wording and schedules. It cannot reproduce every backend action. The snapshot omits shared catalogs, historical bids, documents, labor allocations and other cost inputs. Totals and margins are illustrative. Connected imports, robot runs, uploads, messaging, publishing and saving bid edits to production are unavailable. The build excludes production auth and database modules and blocks network connections from the frame.


## Drawing preview

Each row on the 5198 preview carries a temporary planKey. Only opening Plans requests that bid's drawing sources. The local host accepts a same-origin POST to /bid-plans with the X-Bids-Preview and X-Plan-Key headers. Its in-memory lookup returns the PlanSet shape in planSources.ts, with the main link first, additional bid_plan_sets and CountTooling links, and the existing sheet index from bids_plan_pages. Neither the database IDs nor drawing URLs go in the board list or the offline artifact. Restarting the host invalidates prior keys.

The Plans view sits outside the disconnected editing frame. The host marks the primary drawing link with `main: true`. For that set only, the modal requests `/bid-pdf` with the same headers. The reader resolves the key against its own bid list and calls `fetchBidDrawing` with its signed-in client and the matched bid ID. Return the resulting PDF as `application/pdf` with `Cache-Control: no-store`. Never accept a caller-supplied URL or database ID. The reader and session stay outside the sample bundle.

This uses the Bids page’s `plan-fetch` service. It can update three bid fields on access — `plans_robot_readable`, `plans_robot_probed_at` and `plans_robot_probe_note`. The spike does not write to the sheet index. The viewer uses the shared PDF.js opener. Serve the built worker and PDF.js assets under the same origin as the preview, including the wasm, cmaps and standard_fonts directories from the installed pdfjs-dist package.

Check an indexed set by selecting a sheet, zooming in, switching to Labor and returning to Plans. The page and zoom should persist without another download or Google sign-in. For unindexed sets use the PDF page controls. Secondary links and Open original still use the external provider. If Bids cannot read the main set, the modal offers a retry and the original link. The offline sample uses a fictional floor plan.
