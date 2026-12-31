# Astra rounds

Install the [sealed worker](../../docs/migrations/20261231083735_sealed_estimator_inputs.md) with the matching migration. Each turn is ephemeral. Keep bidding notes and completed takeoffs off the input PDF.

The takeoff pass records visible centers and segments plus any verified sheet calibration. Install the updated rounds.py after the independent_takeoff_marks migration. A missing plot leaves the measured or modeled quantity available without an overlay.

Assigned estimators can explicitly request an eligible unsent plumbing bid set to Beside me. A dev can enable Automatic Astra pickup on the Bid Board. After explicit requests and replies, the next idle check takes one eligible bid, including an unassigned bid. Turning it off leaves the current turn and requested work alone. A new seat starts with pickup off. With scheduling off, run a manual round for each turn. Keep the first attended check synthetic.

The checker starts **one** Codex CLI turn for each claimed bid or reply. It never controls an existing personal desktop chat. Once installed, it checks every 60 seconds while the operator is logged in and the Mac is awake. Each idle tick makes one HTTPS request to twin-mcp and launches no model. One busy turn occupies the worker. The first turn saves a fixture checkpoint. A second automatically starts a fresh ephemeral turn with its own sealed count checkpoint and the same PDF to produce itemized scope, linked book entries and labor hours. An existing automatic count draft can continue when the dev switch is on. Approved drafts and unanswered questions stay put. A question releases it. An answered bid moves to the front without interrupting the current turn. The latest answer goes first. Fresh requests keep their arrival order.

## Try it offline

From the repo root, run these without a key or a running app.

```sh
python3 -B -m unittest discover -s scripts/astra -v
bash scripts/astra/test-db.sh
python3 -B scripts/astra/rounds.py --plist | plutil -lint -
```

The Python tests stub Codex and the network. A real Poppler test uses a generated blank page if pdftoppm is available. The shell test needs PostgreSQL server utilities on PATH. It starts a temporary private socket, installs minimal fixtures, applies the migration twice and checks the SQL contracts. The fixtures stub the app-wide policy installers and Beside me helper. They do not establish full-schema compatibility. Before rollout, repeat with the repository's full migration bed and verify trigger behavior, twin routing, worker stopping and the deployed plan fetch against an isolated environment.

## Operator setup after approval

1. Verify the organization permits this use of the intended ChatGPT account, including unattended execution, usage limits and data handling. Use a dedicated macOS login on a protected rounds Mac, no shared account credentials, no unrelated tools or managed connectors. Confirm the intended workspace and Astra Extra High access interactively. Install Python 3.10+, Poppler (pdfinfo and pdftoppm in the same directory) and Codex CLI. Check `codex login status` under the background user. The checker expects a ChatGPT login, strips provider environment variables and refuses to fall back to API billing. See [non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode) and [authentication](https://learn.chatgpt.com/docs/auth). A status check cannot establish plan eligibility or remaining usage.
2. After merge, follow the repo's `supabase db push` process, then deploy **twin-login, drive-intake, plan-fetch and twin-mcp** and the client. Confirm all four versions before provisioning. Keep ordinary robots on separate twins. Under **Settings → Digital twins**, choose an unused estimator twin with no open work or other keys. Choose **Issue key → Issue Astra test key**. This reserves the single test seat. Never paste the key in chat, a connector, a plist or a shell command.
3. Copy the reviewed worker to a stable private location. Run the following as the intended background user. The configure prompt accepts a hidden paste and refuses to replace an existing key. Clear the clipboard afterward.

```sh
umask 077
home="$HOME/Library/Application Support/ClickTooling/Astra"
mkdir -p "$home"
install -m 700 scripts/astra/rounds.py "$home/rounds.py"
python3 "$home/rounds.py" --configure
python3 "$home/rounds.py" --plist | plutil -lint -
```

4. **Only with permission to use the account**, test `python3 "$home/rounds.py" --once` manually first. This is a live claim and can use subscription capacity. Confirm no model turn on an empty queue. Using a synthetic ZZ Test plumbing bid assigned to the tester in Beside me, request a count on one PDF (at most 12 MB and 16 pages). Verify an answer resumes the bid in a fresh session with no reply text, a repeat answer creates no turn and each bid has independent inputs. Test a plan change, stop, lost receipt and revocation before unattended use. Nothing in this pilot submits a bid.
5. Only after the attended trial, register the per-user LaunchAgent. The generated plist captures the current absolute executable paths. Regenerate it after moving them. The log contains time and status only.

```sh
mkdir -p "$HOME/Library/LaunchAgents"
plist="$HOME/Library/LaunchAgents/com.clicktooling.astra-rounds.plist"
python3 "$home/rounds.py" --plist > "$plist"
plutil -lint "$plist" && launchctl bootstrap "gui/$(id -u)" "$plist"
launchctl print "gui/$(id -u)/com.clicktooling.astra-rounds"
```

## Stop and recover

Use **Stop the rounds** for that key in the robot Console first. A running lease is fenced immediately. A worker checks its lease between stages and every 25 seconds during inference. A credential that was stopped or revoked cannot save. To unload on the Mac use `launchctl bootout "gui/$(id -u)/com.clicktooling.astra-rounds"`. Revoke the dedicated key before retiring the Mac or rolling back any function. Cancel outstanding test requests. Never roll back the key protections while an Astra key remains valid.

The server holds expired leases after three minutes. During rendering the checker renews every 25 seconds for up to five minutes. It retries a dropped progress connection once. After ten minutes the dispatcher may retry the first automatic plan failure for a revision once, with no reply, thread or result. Check the dev switch before retiring a worker. A failed or ambiguous turn never causes automatic re-inference. The checker retries the identical save once. Check the sheet before requesting a fresh count. A replacement key needs a fresh request. The worker ends a model turn after 20 minutes. It writes no raw plan, response or answer to the status log. New turns use ephemeral sessions with no thread resume. Use the approved account retention policy and encrypted storage. After a hard crash, inspect the private working directory for abandoned temporary files before reuse.

## Boundaries

Use bash scripts/astra/test-auto-full.sh to verify the migrated schema, booking and seal. The input is one plan PDF. A changed plan link, plan-set record, owner or bid eligibility invalidates pending results. On resume the checker also compares PDF bytes. An unrecorded in-place file replacement while a turn runs cannot be detected from the app record. File each revision as a plan set and re-request the work. Astra estimates the plumbing base scope only. The assigned estimator sees the comparison on the robot sheet according to the visibility setting. A supported mileage value and the global Robot Default travel entry are required. No external price lookup, quote submission or outbound communication occurs. Use synthetic inputs for testing.

Use the same sanitized practice cases to compare human counts, misses, duplicates, sheet citations, unmatched rates, review time, wall time and account usage before expanding access. Require zero cross-bid resumes, duplicate launches, idle model calls, stale approvals and sends. Have an estimator check each line. A passing queue test says nothing about takeoff accuracy.

## Recover a held takeoff

The worker reports a checked field and optional row number as a short code on failure.
A failed check never publishes a rejected row or price.
The operator can check the named field with the estimator.
A retry from saved counts is an explicit action in Robot Review.
It preserves the digest and review history and rotates the queued event. Only sealed counts carry forward.
An older worker can still report a broad reason.
A held first pass has no takeoff checkpoint.
Never test a deployment with a live claim.

## Question locations

Both passes request [drawing regions](../../docs/migrations/20261231032832_robot_question_focus.md) from the same attached page images during the regular turn. The estimator sees suggested marks only on verified sheets in Robot Review. Missing locations leave the question usable. The viewer generates close-ups locally and stores no extra plan images. Install the reviewed file atomically at the existing LaunchAgent path after migration. Leave the key, settings, schedule and running process untouched.

## Clarifying a waiting question

Both passes request a recommendation line and two complete actions within the existing question limit. The estimator can ignore or edit them. Updating the installed rounds script affects future turns. It never reclaims an existing bid or resumes one by itself.

After queued work, a checker advertising clarification support can claim a [private second look](../../docs/migrations/20261231042929_robot_review_clarification.md). It checks the same file digest and starts an isolated model session with the drawings, the shared question and the reader’s recent exchange. The estimate never receives those messages. A human answer requeues an independent turn without passing along the answer.
