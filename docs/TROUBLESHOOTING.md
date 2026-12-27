# PipeTooling Troubleshooting

---
file: TROUBLESHOOTING.md
type: Troubleshooting guide
purpose: Common issues and how to resolve them
audience: Devs + AI agents
last_updated: 2026-12-15
---

Common issues and how to resolve them.

---

## White screen after app update

**Symptoms**: App shows a blank white screen even after hard reload. Often happens when the app was open during a deploy (e.g. phone left open).

**Cause**: Service worker or browser cache serving stale/corrupted assets. The classic variant: clicking a nav button while running an old build — the route chunk's hashed URL no longer exists after a deploy, the dynamic import 404s, and (before v2.811) the rejection had no error boundary, unmounting the whole tree.

**Auto-recovery (v2.811+)**: a failed route-chunk load now shows "Updating app…" and reloads the app once automatically, after any write still in flight has come back or half a minute at most (v2.7710) ([src/lib/chunkLoadRecovery.ts](../src/lib/chunkLoadRecovery.ts): `vite:preloadError` listener in `main.tsx` + `RouteChunkBoundary` around the route outlet in `Layout`, and since v2.6900 a second one around `<Routes>` in `App`, so a page outside the Layout, such as a box label's `/b/:code`, or a provider above it that loses its chunk shows *Updating app…* or the fallback, not an empty page). Repeated failures within 60 s stop auto-reloading and show a visible fallback with a **Reload** button and a **Fix app** link instead of a white screen. That **Reload** asks the network first and reloads only on an answer (v2.8458, `src/lib/routeReload.ts`): with no answer it says *No signal, so nothing was reloaded. Press Reload when the signal is back.* and the caches stay. A reload waits three seconds at most for its wipe of the service worker and the caches before it navigates, and ten seconds after one has fired with the page still there *Updating app…* gives way to the fallback and a dead **Reload** comes back with *The reload did not finish. Press Reload to try again.* (v2.8562, `wipeBeforeLeaving` in `src/lib/hardReload.ts`): `unregister()` waits behind an install of the same worker, which had no end the page could count on. While the browser says it is offline nothing reloads by itself (v2.8327): a reload then empties the caches and lands on the browser's own error page, so the fallback shows at once. A page a customer opens from a link draws its own version of all this (`PublicPage`): its loading look in place of *Updating app…*, and *This page did not load. Check your signal, then try again.* with **Try again** in place of the staff fallback. On a phone that says it is offline every **Try again**, the first one too since v2.8431 (the second and each one after since v2.8379), asks the network once (one small `no-store` request for the site's own icon, `probeForSignal` in `src/lib/publicPageLoad.ts`) and reloads only when the site's own server answers, because a phone can say it is offline when it is not and a reload with no network lands on the browser's error page; on a no the page says *Still offline. Try again when you have a signal.* and stays, after *Checking for a signal…* has shown for half a second (v2.8463), so a press never looks dead.

**No reload the app starts by itself goes over words someone typed** (v2.8471, `src/lib/typedText.ts`): while a textarea, a box edited in place or a one-line field the person typed into holds words, the recovery reload does not start and the fallback or the window's line shows, and words typed after it started hold it until they are sent or cleared. A window whose code did not come (*The job could not open…*) cannot be loaded again by the same page in Chromium, which keeps a failed import, so once the signal is back and the page is quiet the app asks for its lost windows again (`useWindowCure`, `src/lib/windowCure.ts`): Safari and Firefox load them, Chromium fails the ask and that starts the one recovery reload, so the next press opens the window. Over typed words the line reads *…The app must reload first, and it will not reload over what you typed. Send or clear it, then press again.*

**The page's own script lost (v2.9154, finding 767)**: the recovery above lives in the app's script, so it cannot help a page whose own `assets/index-<hash>.js` answered 404, as a link opened in the minute a deploy lands can. A script in `index.html` itself (between the `entry-load-guard` marks, constants in [src/lib/entryLoadGuard.ts](../src/lib/entryLoadGuard.ts)) hears the failed file, draws *Loading…*, and loads the page again by the hard reload's own road: at once, then after 3, 8 and 20 seconds, four tries in three minutes, then *This page did not load. Check your signal, then try again.* with **Try again**. Offline, inside a frame, or with no `sessionStorage`, it shows the words and the press and reloads nothing by itself. Since v2.9184 that script's comment does not name the app's entry file: `deploy.yml` refuses a built page that still holds `main.tsx`, the build keeps an inline script whole, and v2.9154's comment stopped every client deploy from 14:29 UTC on 2026-12-02 until the fix, so `entryLoadGuard.test.ts` now holds `index.html` to one mention, in the module tag the build rewrites.

**A stylesheet from another host that stalls (v2.9826, FD-0095)**: the guard above hears a file that failed, not one that never answers, and it leaves other hosts' files alone. A plain link to a font sheet held the first draw and the app's own script until its host answered, so a stalled one left a phone white. Each such link in `index.html` now loads behind the page with `media="print"` and turns its sheet on with `onload="this.sheet.media.mediaText='all'"`, never `this.media='all'`, which makes Safari ask for the sheet a second time and can stall again. `src/lib/outsideSheets.test.ts` holds it on every PR and `e2e/stalled-sheet.spec.ts` in a browser at phone width.

**A deploy of `main` that failed (v2.9211, v2.9215, v2.9253 and v2.9254, punch list #480)**: a merge is not live until its **Deploy to GitHub Pages** run is green, which `npm run check:live -- <PR number>` reads on the live site itself (exit 0 when that merge is live, 1 when not yet, 2 when it could not tell; with no number it names the live commit and how many merges on `main` are not live), from the `build.json` the deploy writes beside the page with its commit, its time and its run (`scripts/check-live.mjs` and `scripts/write-build-stamp.mjs` over `scripts/lib/liveBuild.mjs`, held by `src/lib/liveBuild.test.ts`); a failed run opens one GitHub issue with the label `deploy-failed` that names the job, the run, the commit and how many merges wait (`.github/workflows/deploy-issue.yml` over `scripts/lib/deployIssue.mjs`, 25 tests); a later failed run adds a line to it, the next green deploy of `main` closes it, a cancelled run does nothing, and the merge queue is not stopped. Read it with `gh issue list --label deploy-failed --state open`, then `gh run view <id> --log-failed`. The check a built page passes before it goes live is `node scripts/check-built-page.mjs dist` (`npm run check:built-page`, rules in `scripts/lib/builtPage.mjs`, held by `src/lib/builtPage.test.ts`), which prints every rule a page breaks; the merge queue's build runs it too, after a `vite build` (`ci.yml`'s job **build the page and check it**, in the queue alone), so a page the deploy would refuse is turned back before it merges, and a PR's own run still does neither.

**Sign-in on a link to a page the phone's copy does not know (v2.9154, finding 762)**: an older kept copy of the app sent an address it did not know to `/`, so a signed-out phone that scanned a new page's code was asked to sign in, and a second scan worked. The last route now draws `UnknownPath` ([src/lib/unknownPath.ts](../src/lib/unknownPath.ts)): with a service worker in charge it asks whether a newer build is out and, on a yes, loads the same address again from the network, once in ten minutes for an address, and never for an address the newest build itself did not know that day. A copy kept from before v2.9154 has neither mend until its next update: scan again, or use **Fix app** below.

**Solution** (if a white screen still appears):
1. Navigate directly to **Fix app**: `https://yoursite.com/fix-cache.html` (replace with your app's base URL)
2. Click **Fix app**
3. The page will unregister service workers, clear caches, clear app localStorage, and reload

**Prevention**: Bookmark `/fix-cache.html` or use the link in Settings → Fix app. Since v2.813 the app also updates itself properly: the app reloads itself onto a new deploy at a quiet moment (first paint before any touch, a route change — a new page or a new `?tab=` (v2.4214) — with nothing open, idle — hidden 5 min or untouched 30 min — with nothing unsaved and no write in flight, never over words someone typed and has not sent (v2.8499, `pageHoldsTypedText`), never while a sign-in link's landing is storing its session (v2.9383, `landSignInLink`), and looked at a second time when the reload would fire, where a write is waited out and a touch, typed words or anything open hands it to the pill (v2.7600): [src/lib/autoReload.ts](../src/lib/autoReload.ts), [src/lib/unsavedWork.ts](../src/lib/unsavedWork.ts); inline editors keep a per-tab draft that comes back after the reload, [src/lib/reloadDraft.ts](../src/lib/reloadDraft.ts); v2.3740–v2.3742) and otherwise shows "A new version is ready", since v2.9297 a line above the app's bar on a page inside the Layout ([src/components/layout/UpdateLine.tsx](../src/components/layout/UpdateLine.tsx), `src/lib/updateLine.ts`) and the floating pill on a page outside it (prompt-mode service worker, [src/components/UpdatePrompt.tsx](../src/components/UpdatePrompt.tsx)), whose **Reload** over typed words reloads nothing at first: the page is walked through each place that holds them, ringed for a second, and the press becomes **Reload anyway** (v2.8499, `src/lib/typedTextTour.ts`, `src/lib/updatePillWarn.ts`); the gear menu's **Hard Reload** and **Reload** on a page that could not load ask the same way through one bar (v2.8513, `src/lib/reloadOverWords.ts`, `src/components/ReloadOverWordsBar.tsx`) and long-lived tabs check for updates hourly and on tab re-focus — stale builds, the raw material for these white screens, should now be rare.

**A screen that looks like the version before, while Release notes names the newest (v2.9909)**: the device ran the earlier build when the screen was looked at, and updated itself on the move to Settings, which is a quiet moment. A new build's files are saved before the app can reload onto it, so the first screens after the app is opened can be the earlier build's. Settings → Release notes says under *Current version* when this device changed to it and what it ran before (`src/lib/buildSeen.ts`): a time a minute old means the screen was the build before, and a second look at the screen settles it. A time hours old with the screen still wrong is a real defect in the screen.

**Slow for one person, not stuck (v2.9273)**: do not send them to Fix app, which clears the cached files and measures nothing. Have them press **Check my connection** in the Fix app box at Settings → Advanced (`ConnectionCheckCard.tsx`, kernel `src/lib/connectionCheck.ts`) and paste **Copy the report** back. It times the site, the API's health address, their own `users` row and the Bids list read, three tries each, and its top sentence says whether the slow part is their connection or the app's own reads. Nothing is kept or sent. Helpers and subcontractors do not have Advanced.

---

## Supabase database unresponsive / high disk I/O

**Symptoms**: App looks "database down" office-wide; Supabase Dashboard slow or not loading table counts; "High Disk I/O" in metrics; app can't connect.

**Every office-wide freeze so far has been a lock pileup or an instance stall — never a crash and never a capacity problem.** Do NOT reflexively restart, pause/restore, or upgrade compute: a restart destroys the evidence, and in the lock-pileup case it only helps by accident.

**Steps, in order**:

### 1. FIRST: run the freeze triage — /db-freeze
Run the `/db-freeze` skill in Claude Code (or follow [DB_FREEZE_RUNBOOK.md](./DB_FREEZE_RUNBOOK.md) manually). Its 30-second probe distinguishes the two failure modes, which need opposite responses:
- **Mode A — lock pileup**: CLI connects, `supabase inspect db blocking` names a blocker. Fix by terminating just the blocking backend (`SELECT pg_terminate_backend(<pid>);`) — no restart.
- **Mode B — instance stall**: CLI cannot connect at all, no lock waits visible. Restart is the correct and only lever — but only after the runbook's evidence capture, and only when its criteria say you are in Mode B.

### 2. Check for a platform outage
[Supabase status](https://status.supabase.com) — if both the DB-touching and HTTP-only probes hang, suspect networking or a platform incident rather than your database.

### 3. Find and terminate long-running queries (Mode A follow-up)
Via `supabase inspect db long-running-queries --linked`, or in SQL:
```sql
SELECT pid, now() - pg_stat_activity.query_start AS duration, query, state
FROM pg_stat_activity
WHERE (now() - pg_stat_activity.query_start) > interval '30 seconds'
  AND state != 'idle'
ORDER BY duration DESC;
```
To terminate a query: `SELECT pg_terminate_backend(<pid>);`

### 4. Critical autovacuum (cannot be stopped)
If a wraparound-prevention autovacuum is running, it cannot be terminated. Monitor progress and wait it out:
```sql
SELECT relid::regclass AS table_name,
       round(100.0 * heap_blks_scanned / nullif(heap_blks_total, 0), 2) AS pct_scanned
FROM pg_stat_progress_vacuum;
```

**Not remedies**: upgrading compute (capacity has never been the problem — see DB_FREEZE_RUNBOOK.md), and pause/restore cycles (this is a paid project that never auto-pauses; pausing is pure downtime plus evidence loss).

---

## Cursor agents: “Supabase crashed” / outage triage

In this repo, **Cursor** loads **[`.cursor/rules/supabase-incident-triage.mdc`](../.cursor/rules/supabase-incident-triage.mdc)** (**always-on** for this project). Say things like **Help me figure out why Supabase crashed** or **Postgres was unhealthy** and the agent should run **`./scripts/capture-supabase-incident.sh`** (or equivalent **`supabase inspect db … --linked`**) and follow **`docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md`**. You still need **`supabase link`** (or MCP) on the machine running commands, and **Dashboard → Logs** export for the same UTC window when gateway/API errors dominate.

**Related:** **`RECENT_FEATURES.md`** **v2.454** — app-side Realtime/refetch mitigation (**`useDocumentVisibility`**, debounced financial pins, narrower **`clock_sessions`** subscriptions on Dashboard / People / Banking).

---

## Duplicate key error when pinning

**Error**: `duplicate key value violates unique constraint "user_pinned_tabs_user_path_tab_key"`

**Cause**: Trying to add a pin that already exists for that user/path/tab.

**Resolution**: The app now treats this as success (no error shown). If you still see it, ensure you're on the latest build. The `addPinForUser` function handles duplicate inserts gracefully.

---

## Imitate redirects to localhost instead of production

**Symptoms**: Clicking "imitate" on People or Settings (on pipetooling.com) redirects to `http://localhost:3000/#access_token=...` instead of the production URL.

**Cause**: Supabase Auth **Site URL** or **Redirect URLs** not configured for production. Magic links use the Site URL when the requested redirect is not in the allow list.

**Solution**:
1. Go to [Supabase Dashboard](https://supabase.com/dashboard) → your project
2. **Authentication** → **URL Configuration**
3. **Site URL**: Set to your production URL (e.g. `https://pipetooling.com`)
4. **Redirect URLs**: Add your production URL pattern, e.g. `https://pipetooling.com/**`
5. Save and try imitate again

**See also**: [login-as-user DEPLOY.md](../supabase/functions/login-as-user/DEPLOY.md) Step 3

---

## Password reset emails never arrive (500 "Error sending recovery email")

**Symptoms**: `/reset-password` shows success but no email arrives; the auth API returns `500 unexpected_failure` with "Error sending recovery email" (same for any email Supabase Auth itself must send).

**Cause**: Supabase Auth's mailer has no working SMTP behind it. App-sent emails (invite, sign-in link, notifications, estimates) are unaffected — they go through the Resend API in Edge Functions — but **password reset** uses Supabase's built-in `/auth/v1/recover`, which needs Auth SMTP.

**Solution**: Configure Resend as the Auth SMTP provider:
1. [Supabase Dashboard](https://supabase.com/dashboard) → project → **Project Settings** → **Authentication** → **SMTP Settings** → enable **Custom SMTP**
2. Host `smtp.resend.com`, Port `465`, Username `resend`, Password = the Resend API key
3. Sender: `team@noreply.pipetooling.com` / "PipeTooling" (domain is verified in Resend)
4. Raise the Auth email rate limit (default is a few per hour) and review **Email OTP expiration** (governs how long invite/magic/recovery links stay valid)

**Verify**: `curl -X POST "$SUPABASE_URL/auth/v1/recover" -H "apikey: $ANON_KEY" -H "Content-Type: application/json" -d '{"email":"<existing user>"}'` → expect HTTP 200.

---

## Sign-in not working

**Check**:
1. Database is responsive (see "Supabase database unresponsive" above)
2. Correct email and password
3. User exists in Supabase Auth and `users` table
4. [Supabase status](https://status.supabase.com) for outages

---

## `[row-cap]` console error — a list silently stopped at 1,000 rows

**Symptoms**: the browser console shows `[row-cap] <table> returned exactly 1000 rows with no limit — PostgREST's max_rows cap silently truncated it.` Users see the same thing as a *missing data* bug: a search that can't find something that exists, a row that renders blank, a total that is too low, a report that only covers part of the company. Nothing errors.

**Cause**: PostgREST answers every read that sets no `limit` with the first `max_rows` (1,000) rows and a 200. Tables cross the cap quietly as the business grows — `material_parts` (Plumbing) did in June 2026 and the Takeoffs part search lost "DI…" through Z until v2.2755. The tripwire in [`src/lib/supabaseRowCapTripwire.ts`](../src/lib/supabaseRowCapTripwire.ts) (wired into the client in `src/lib/supabase.ts`, v2.2756) inspects every response's `Content-Range` and reports the first hit per table per session.

**Fix** (pick one, at the call site the message's `path` points to):
1. **Page it** — `fetchAllRows` / `fetchAllRowsChunkedIn` from [`src/lib/supabasePaging.ts`](../src/lib/supabasePaging.ts) with a stable `.order()`; add a regression test with the fake-cap client (`makeFakeRowCapSupabase` in `src/test/fakeRowCapSupabase.ts`; pattern: `src/lib/bids/partAssemblyIndexIo.test.ts`).
2. **Bound it** — `.limit(n)`, `.in('id', ids)`, or a narrower filter, when the surface only ever needs a slice.
3. **Prove it isn't capped** — `select('…', { count: 'exact' })`: a known total ≤ 1,000 silences the tripwire, because exactly 1,000 real rows is then a fact, not a symptom.

Never raise `max_rows` instead — it moves the cliff and hides it again.

## "No connection — check your signal" vs "You don't have access" / "This link points to something that doesn't exist"

**What the messages mean (since v2.2843)**: every database failure is classified by *class*, never by message text (`src/utils/errorHandling.ts` → `DatabaseError.kind`):

| The user sees | `kind` | What happened | Retried? |
| --- | --- | --- | --- |
| "No connection — the app couldn't reach the server, so nothing was saved. Check your signal and try again." | `network` | The browser's `fetch` itself rejected (`TypeError: Failed to fetch` / `Load failed`); supabase-js reports it as `code: ''`, `status: 0`, and `functions.invoke` as a `FunctionsFetchError` around it (*Failed to send a request to the Edge Function*, read as the network since v2.5986; one around an `AbortError` is a timeout and is not). The request never reached the server. | yes (4 attempts, jittered backoff) |
| "No connection, so this could not load. Nothing was lost. It loads again when the signal is back." | `network` | A read on `OfflineRetryPanel` with `idempotent` (every crew read since v2.5962) never reached the server. `offlineRecoveryState` draws this read sentence in place of the write sentence above (v2.6325, punch list #224), since a read saved nothing and the write sentence beside a press kept on the phone read as the press failing. A panel's own `offlineMessage` wins over it. | yes, by itself on the browser's `online` event |
| "No connection, so the clock could not load today's time. It loads again when the signal is back." | `network` | The clock's own read (`ClockInOutButton`) never reached the server. It reads in its own words on `OfflineRetryPanel` (`offlineMessage`, v2.6198), never the write sentence, since it can sit under a press kept on the phone. | yes, by itself on the browser's `online` event |
| "You don't have access to this <thing>." / "You don't have permission to <operation>." | `server` `42501` | RLS or a grant refused the read/write. Check the role's policies (`docs/ACCESS_CONTROL.md`), not the wifi. | no |
| "This link points to something that doesn't exist any more." | `server` `22P02` / `PGRST116` | A malformed id reached a uuid column (the week grid's `?jobId=bid:<uuid>`, J18-F1) or `.single()` found no row (deleted record, stale link). | no |
| "Couldn't load <thing>: <server message>" / "Failed to <operation>: <server message>" | `server` other | PostgREST answered with some other code — missing column, constraint, RPC error. The server message is the lead. | only transient codes (`40001`, `40P01`, `53xxx`, `08xxx`, `PGRST000-003`) or 408/429/5xx with no code |

**What this means** (v2.5919): an error line carries a door (`ErrorDoorButton` / `ErrorDoorCard`, `components/help/ErrorDoor.tsx`); `errorFamilyOf` (`lib/help/errorGuides.ts`) reads the class into one family — network, access, broken link, sign-in, timeout, the server's words or the page — and the card answers what happened, what was saved and what to do, opening that family's Getting Started guide in a new tab; every `OfflineRetryPanel` draws it, as do the Physical inbox and the Legal desk's read failure, and a press records `error_door_opened`.

**If a user reports "No connection" on good wifi**: open the console — every shown error logs one `[error-class] <kind> <code> <operation>` line per (kind, code, operation) per page load (`src/lib/errorClassTelemetry.ts`). `network - <op>` with a working connection means something upstream of PostgREST (Cloudflare, DNS, a service-worker fetch) rejected; `server <code> <op>` rendering the offline copy should be impossible — file it against `errorHandling.ts`.

**A plain object thrown bare (v2.5898, v2.5935)**: a Supabase result's `.error` is a plain object, and `if (error) throw error` throws it as is. `formatErrorMessage` reads it by its `code` and `status` under the same table, and the screen's own sentence leads: *Failed to delete. You don't have access to this record.* for a code with a sentence of its own, *Could not save the note: duplicate key value violates …* for any other reason. An Error that carries a code reads the same way; a `DatabaseError` keeps the operation's own words (*You don't have access to this fixture name audit.*). Since v2.5935 no screen reads `e instanceof Error ? e.message : '…'` (`npm run check:error-words`), so a refused write shows its row of the table instead of the screen's fallback. A user who still sees a bare *Failed to save* is on a build older than v2.5935.

**On a public page or a portal card (v2.5965)** the words are the class, or the sentence our own function wrote for the reader, never other server text (`/rate` is the exception: a refused or unreadable load shows its bad-link words, and a throw or a failed save *Check your connection and tap again*): `src/lib/portal/portalFailure.ts` turns a thrown value (`errorKindOf`) or an answer's HTTP status into *No connection* with **Try again**, *This link is no longer active* (a load answered 404 or 410 with no code the page words itself), or *We couldn't record that. Please call the office.* with **Call the office** where the page has the number (*Please try again later.* where it has none), drawn by `PortalFailureNote`, in English or Spanish (`gc/portalI18n.ts`, the `fail*` keys). An answer whose `error` is, exactly, one of the sentences the public functions write for the reader (the `said*` keys, English verbatim; `knownPortalRefusal`) reads that sentence in the page's language instead, so *This offer has expired — call the office if you still want it.* reaches the sub, in Spanish too. `portalFailure.test.ts` finds each such English sentence in a function's source, so a reworded function sentence fails CI until its key moves with it. A page keys a structured `code` it knows to its own words (the bid room's `closed`, the contract's `paper_changed`, the review room's `watching`). A customer who reads the class sentence was refused for a reason no known sentence carries: it is in the function's log (the dashboard's Edge Functions logs), not in the app. The law firm's portal keeps its own list (`firmFacingErrorLine`, v2.4646) for answers and reads its throws by the class. On a staff or crew screen a failed load draws `OfflineRetryPanel` instead (v2.5962): Retry re-runs the same read, the panel reads again by itself once an `online` event arrives (idempotent reads, up to `OFFLINE_AUTO_RETRY_CAP`), and a server refusal shows its sentence with no Retry.

**Before v2.2843** the offline copy was fabricated for ~100 `fetch…`-named operations: the `Failed to fetch<Op>:` prefix contained the literal `failed to fetch` token, and `isRetryableError` retried on the bare word `fetch`. Any refused or malformed read looked like an outage and was retried four times. If you see that pattern on an old build, it is the message that is wrong, not the connection.

**Adding a new code family**: extend `ACCESS_DENIED_CODES` / `BROKEN_LINK_CODES` / `TRANSIENT_SERVER_CODES` in `errorHandling.ts` and add the case to `src/utils/errorHandling.test.ts`. Never add a message-text token for a server error.

## "AbortError: Lock was stolen by another request"

**Symptoms**: a read fails at app start with *Lock was stolen by another request* (Safari) or *Lock broken by another request with the 'steal' option* (Chrome), most often after a laptop wakes, on a slow signal, or with several app tabs open.

**Cause**: supabase-js reads the login under a browser lock (`lock:sb-<ref>-auth-token`) before every request. When renewing the login holds it past 5 s, the next request steals it and the one waiting is rejected before it is sent. Since v2.4350 `isAuthLockStolenError` makes `isRetryableError` retry it (every other `AbortError` is still the user cancelling), and both formatters show *The app was busy renewing your sign-in, so this did not load.* A screen still showing it has run out of retries: on `OfflineRetryPanel` the failure is marked `neverSent` and offers **Retry**, which never runs by itself (v2.8598, `offlineRecoveryState`), and on any other screen a reload clears it.

## RPC returns 404 (e.g. approve_clock_sessions)

**Symptoms**: RPC call returns 404 even though the function exists in the database.

**Solutions**:
1. Reload PostgREST schema: `NOTIFY pgrst, 'reload schema';` in Supabase SQL Editor
2. Ensure client uses `db: { schema: 'public' }` (see [src/lib/supabase.ts](../src/lib/supabase.ts))
3. For approve_clock_sessions, the app uses [approveClockSessions](../src/lib/approveClockSessions.ts) helper with fetch fallback

**Note**: a separate, harmless kind of 404 is the SPA **document** 404 on deep links (e.g. `GET /dashboard`) — GitHub Pages serves `404.html` (a copy of `index.html`) and the app still loads. In-app **Hard Reload** avoids the noisy document 404 by loading `/` first and restoring the route via `history.replaceState`; see [src/lib/hardReload.ts](../src/lib/hardReload.ts) and the inline script in [index.html](../index.html).

**See**: [RECENT_FEATURES.md](./RECENT_FEATURES.md) v2.125, v2.191

---

## RPC read answers 400 `42703 column record.<x> does not exist`

**Symptom** (v2.6125): a `.rpc()` read that narrows its `select` and orders on a column the select leaves out answers 400 42703 — PostgREST orders an RPC's rows on the columns its select returns; a filter on such a column answers 200, and a table read is never affected. Fail-soft callers read it as zero (Quickfill's Unpriced fixtures did for a month). **Fix**: select every column the read orders on (`unpricedFixturesIo.test.ts` pins it). The lens's PostgREST (`src/lib/lens/answer/postgrest.ts`) answers such a read 200, so a lens walk cannot catch it.

---

## "infinite recursion detected in policy for relation X"

**Symptoms**: A read or write on a table fails with `infinite recursion detected in policy for relation "<table>"`. Seen 2026-07-04 on **every** `public.users` UPDATE (role changes, profile edits) — the failing policy queried `users` inside a `users` policy.

**Cause**: An RLS policy on a table references **that same table** in its `USING` / `WITH CHECK` expression (e.g. `EXISTS (SELECT 1 FROM users WHERE …)` inside a policy **on** `users`). Postgres re-applies the policy while evaluating the subquery → unbounded recursion.

**Solution**: Move the self-referential check into a **`SECURITY DEFINER`** helper function (which bypasses RLS), then reference the helper from the policy. The repo already does this for the common role checks — `is_dev()`, `is_master_or_dev()`, `is_estimator()`, `is_user_notes_editor()`, etc. Pattern and rationale are in [ADDING_A_NEW_ROLE.md](./ADDING_A_NEW_ROLE.md) ("Helper Functions"). Never put a bare `FROM <same-table>` subquery in a policy on that table.

---

## Deploy failed in build, and the log only says `[copy-404] ENOENT … dist/404.html`

**Symptoms**: main's deploy (`deploy.yml`) fails in the build step and Vite's *error during build* line names only `[copy-404] ENOENT: no such file … dist/index.html → dist/404.html`. The PR's checks were green, because they never run `vite build`.

**Cause**: Rollup runs the `copy-404` plugin's `closeBundle` even after a failed bundle; before v2.5588 the plugin's `copyFileSync` threw on the missing `index.html` and replaced the build's own error. The real error on 2026-10-16 was every lesson `.md` parsed as JavaScript by a lazy `import.meta.glob` with no `?raw` (fixed in v2.5589).

**Fix**: since v2.5588 the plugin returns when there is no `index.html` to copy, so the log shows the error that stopped the build; read that line. Run `npm run build` locally before arming a change to a glob, an asset import, `vite.config.ts` or `index.html` — a PR's own run never builds, and the merge queue's build leg turns a broken build back.

## Investigating errors under load (CLI + logs)

For **timeouts**, **503s**, **DB contention**, or “everyone clocked out and the app died”:

1. **AI agents / Cursor:** start with **[docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md](./runbooks/AGENT_APP_CRASH_INVESTIGATION.md)** (ordered checklist, what CLI cannot see, 28P01 auth). Same file is linked from [AGENTS.md](../AGENTS.md).
2. Follow **[docs/runbooks/SUPABASE_INCIDENT_RUNBOOK.md](./runbooks/SUPABASE_INCIDENT_RUNBOOK.md)** — `supabase inspect db … --linked`, Dashboard log export, and a correlation table for `clock_sessions` / `jobs_ledger` triggers.
3. **Quick capture:** from repo root run `./scripts/capture-supabase-incident.sh` — writes **`docs/runbooks/supabase-inspect-snapshot/incident-<UTC>/`** (gitignored); attach that folder when asking an agent to analyze an incident.
4. The CLI does **not** replace hosted **Logs Explorer** exports for API/Auth; capture those for the same UTC window as the incident.

---

## Related docs

- [docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md](./runbooks/AGENT_APP_CRASH_INVESTIGATION.md) - Agent playbook: *find why the app crashed*
- [docs/runbooks/SUPABASE_INCIDENT_RUNBOOK.md](./runbooks/SUPABASE_INCIDENT_RUNBOOK.md) - Supabase CLI inspect + platform logs workflow
- [src/lib/hardReload.ts](../src/lib/hardReload.ts) + [index.html](../index.html) - SPA reload / document-404 mechanism (Hard Reload loads `/` then restores the route)
- [RECENT_FEATURES.md](./RECENT_FEATURES.md) - Fix app and pin features (v2.51)
