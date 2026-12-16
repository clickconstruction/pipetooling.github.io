# Twin harness kit — how any agent works PipeTooling

---
file: docs/twins/TWIN_HARNESS.md
type: Twin onboarding / Integration guide
purpose: Everything an agent harness (any provider — Claude, Grok/xAI, GPT, open-source) needs to run a digital twin against the deployed apps — auth, session flow, rules of engagement, and how results are scored. The owner hands a partner this file + a twin token; nothing else is required.
audience: Twin harness operators, External agent providers, Developers
last_updated: 2026-09-30
---

## What you get

One **digital twin account** — a real, flagged user with the **estimator** role — and a
**per-twin token** that can mint sign-in sessions for that account only. Your agent works
the real app in a headless browser exactly as a person would. Everything it does is
attributable to its account (`created_by`, the fleet ledger, per-twin analytics), every
session wears a visible 🤖 banner, and the database itself fences what it may change.

## Signing in (the whole integration)

```
POST https://yewfzhbofbbyvkvtaatw.supabase.co/functions/v1/twin-login
Headers:  X-Twin-Token: <your per-twin token>     (partners)
          — or —  X-Twin-Login-Secret: <master>   (owner/ops only)
Body:     { "email": "twin-estimator-1@twins.pipetooling.local",   // optional with a token
            "redirectTo": "https://pipetooling.com/bids",
            "run": "<mission-id>" }                                 // logged to the ledger
→ 200 { "success": true, "action_link": "https://…verify?token=…" }
```

Navigate your headless browser to `action_link` — it lands signed in on the deployed app.
Notes:
- **Links are single-use and sessions expire** (hours). Re-minting on expiry is a normal
  re-login, not an error. Cap: **6 mints/minute per twin** (429 + retry_after_seconds).
- `401` = bad/revoked token · `403` = account not a flagged estimator twin · `404` = no
  such twin. Tokens are revocable per-partner; the master secret is the fleet kill switch.
- TakeoffTooling (the electrical explode-and-cost app, v2.3082) has the same function at
  `https://awjcdxqhvgnqsrlnoyxr.supabase.co/functions/v1/twin-login` with its own credentials
  (`twin-estimator-<n>@twins.takeofftooling.local`); MCP clients use `mint_session` with
  `app: 'takeofftooling'`. Electrical bids only.
- CountTooling (the takeoff app) has the same function at
  `https://hrqxvfydmvtvwhvefmqc.supabase.co/functions/v1/twin-login` with its own
  credentials (`twin-estimator-<n>@twins.counttooling.local`). **MCP clients don't need
  it**: `mint_session` takes `app: 'counttooling'` (v2.2439) — the MCP server holds CT's
  twin secret, so one per-twin token signs into both apps.

## Bootstrapping a Claude Code session (v2.2863)

The repo's `.mcp.json` registers the `twin-mcp` connector and reads the key from
`$TWIN_ESTIMATOR_1_TOKEN` — MCP servers connect at session start, so a session
launched without the variable cannot repair the connector mid-flight. Keep the
key in a file once (`~/pt-twin-digest/twin.token`, mode 600), then launch with:

```bash
bash scripts/twin-session.sh            # exports the key, execs claude
TWIN_TOKEN_FILE=/path/to/key bash scripts/twin-session.sh
```

Mid-session (or from any non-MCP harness), the HTTP door is equivalent: POST
`https://mcp.clicktooling.com/twin` (v2.3634 — a pass-through in front of the project's
`…/functions/v1/twin-mcp`, which keeps answering) with header `X-Twin-Token: <key>` and a
JSON-RPC `tools/call` body — every verb works identically. Reference the key by file path
(`$(cat ~/pt-twin-digest/twin.token)`), never paste its value into a transcript.

**The Claude app (no repo needed) — v2.3207, Code first since v2.4231.** Desktop's *Add
custom connector* screen cannot send a header, so the door is reached through the
`mcp-remote` bridge in `claude_desktop_config.json` (`--header X-Twin-Token:${TWIN_TOKEN}`,
key as an env value); the app's **Code tab** loads the same connector, no `.mcp.json` or
environment variable needed. Bids → 🤖 Robots → Console → **Copy Code kickoff** copies
`kickoffs/code-operator.md` with this project's URL filled in: the blind rule, a fence to
the connector (no repo files, no other connector), and a serial `next_shadow` loop. A
session without the key in hand cannot call plan-fetch, so the connector hands it the
plan set page by page (`get_plan_pages`, v2.3230): in Claude Code `embed: true` lands
each page as a file the session reads, and a page too heavy to embed is downloaded from
its staged link. **Copy chat kickoff** (`kickoffs/desktop-operator.md`) is the fallback
for a plain chat, which can open neither form — there a person drags each plan PDF in.
`ct_finish_takeoff` handles the CountTooling leg server-side.

**The toolkit and the skill (v2.3109).** `scripts/twin/` ships the shell helpers
(`twin.py <verb>`, `twinrest.py` signed-in reads, `probe_plans.py`,
`set_plans.py`; setup in its README, one allow rule for the main checkout's
`settings.local.json`), and the project skill `.claude/skills/bid/SKILL.md` is
the pipeline in its fixed order: `/bid b482` shadows a live bid, `/bid next`
lets the dispatcher pick, `/bid backtest b376` runs a blind backtest, `/bid
status` reads coverage. A new session needs nothing beyond the key file and that
command; the skill launches every subagent as Fable.

## What to load into the agent

1. `docs/twins/estimator.md` — the role brief (identity, map, loops, vocabulary,
   guardrails). ~4.5k tokens; written for limited-context agents. A pricing twin loads
   `docs/twins/pricer.md` instead; a submittal task adds `docs/twins/submittals.md`.
   MCP clients get all three from the connector (`get_brief`, `get_pricing_guide`,
   `get_submittal_guide`).
2. `docs/twins/APP_DIRECTORY.md` — where everything lives; task→URL index.
3. One mission from `docs/twins/missions/estimator.md` — **verbatim, no extra hints**.

## Rules of engagement

- **The app and the connector, nothing else.** The agent drives the UI like a person, or
  calls the twin-mcp verbs — the pipeline's steps (plans, substrate, takeoff, counts,
  lock, questions, reports) are verbs, each fenced and ledger-stamped server-side. No
  direct database access, no REST or API scraping around them; a step with no verb and
  no screen is an operator-lane `ask_question`, never a workaround.
- **The safety rungs are DB-enforced, per twin, owner-flipped**:
  1. *Tester* — `read_only`: sees everything its role sees, every write blocked.
  2. *Fenced estimator* — writes only bids it **created** or is the **assigned estimator**
     on (+ their child records); everything else read-only. ZZ-prefixed names for test
     records is etiquette on top.
  3. *Working estimator* — same fence; real bids enter it when a human assigns them.
- **Nothing leaves the building without a human**: letters are copy/print; the app sends
  no email on an estimator's behalf. The final "send" is always a person.
- **Report, don't improvise**: bugs and surprises go through the in-app `/help` → feedback
  (it lands in the dev inbox, attributed to the twin) and the mission report. If a mission
  seems to require touching a record it shouldn't, the twin stops and reports.
- **Data sensitivity**: an estimator twin sees real business data (customers, bid values,
  outcomes). A partner seat means the partner's model processes that data — the owner
  grants seats accordingly.

## How results are scored

Missions carry independent verification (see `missions/estimator.md`): the scorer checks
the claim against the app/DB and records pass/partial/fail + every stumble. The app's own
per-estimator analytics (win rate, margins, Estimators pivot) double as the twin's
long-run scorecard, since twins are excluded from human metrics but not from their own.

## Operator runbook (owner side)

- **Mint a twin**: Settings → System → Digital twins → ① mint a twin (`create-user`, role estimator,
  `twin-<role>-<n>@twins.pipetooling.local`), which flags it `is_digital_twin` and `read_only`.
- **Issue a per-twin token**: Settings → System → Digital twins → **Issue key** on the
  twin's card (dev role). The key is shown once; only its sha256 lands in
  `twin_credentials`. Label it per partner — revocation is per-key.
- **Revoke**: set `revoked_at = now()` on the credential row (dev). Master secret rotation
  (`supabase secrets set TWIN_LOGIN_SECRET=…`) kills the whole fleet's ops path.
- **Graduate a rung**: flip `read_only`, or assign a real bid's estimator to the twin.
- **Hand shadow coverage to another person** (v2.3155): Bids → 🤖 Robots → **Console**
  (v2.3224; was Settings → Digital twins) → **Copy handoff prompt** copies
  `docs/twins/kickoffs/shadow-operator.md` — their own key (issued on the Settings card,
  revoked there), the allow rule, the hourly routine with its prompt verbatim. Nothing
  else to explain.
- **Set up Claude Desktop for someone** (v2.3224): the fresh-key card on Settings →
  Digital twins (and the Console) offers **Copy Desktop setup command** — a Terminal
  one-liner (Mac) that asks for the key with a silent prompt, finds `npx` (a Dock-launched
  Desktop can't see a shell's PATH, so the full path is written), and merges the
  `twin-mcp` entry into `claude_desktop_config.json`, creating the `mcpServers` block a
  fresh install lacks. Kernel `src/lib/bids/desktopKickoff.ts` → `buildDesktopSetupCommand`.
- **Set up on this Mac** (v2.3277) — the short way, and the only way an estimator needs: the
  button (Robots → Robot scoreboard → Pricing robot for estimating staff; Console step 1 and each
  fleet row on Settings → Digital twins for devs) mints a one-time setup code through the
  `twin-setup` edge function and shows one Terminal command. Pasted, it redeems the code — the
  key is minted server-side and returned once to that machine — merges the connector into
  Desktop's config, quits/reopens Claude Desktop, and copies the kickoff (the bid robot's
  Code kickoff, the pricer's chat kickoff — `kickoff_for` in the reply). Devs can set up any
  twin; other roles only the pricer. Kernel `buildDesktopSetupCommandFromCode`; table
  `twin_setup_codes`; revoke the resulting key by its label ("Wendi's MacBook") as usual.
- **Set up a Mac from the dev seat** (v2.6187): a dev's agent calls `mint_twin_setup_code` on
  dev-mcp with a label naming the Mac (any twin; the first estimator twin when none is named) and
  runs `python3 scripts/twin/redeem_setup_code.py <code>` — the same code and redeem as *Set up on
  this Mac*, so the key is minted server-side, lands in `~/pt-twin-digest/twin.token` (mode 600) and
  is never printed. The rule for agents: never print or read the key, never issue one by hand;
  mint a code and redeem it into the file. Revoke by the label as usual.
- **Audit**: `twin_runs` (every mint + mission, which credential), `created_by` on
  everything it wrote, the board's Estimator column.
