---
name: "A command line for the dev seat: a second way in for an agent, which costs no room until a command is run"
number: 478
group: ready
status: asked 2026-12-02 (UTC) by the owner · step 1 read both savings small · the owner then said "Build it anyway", so the card is not dropped · steps 2 to 4 are built and wait to merge · step 5 failed its walk of the ask rule on 2026-12-02 and was rebuilt on a deny rule and a person at a terminal, on the owner's "Yes, build that"; it is held for their walk
summary: >
  Today an agent reaches the app through the dev seat, a connector. The names of its verbs and its
  instructions ride in the agent's window on every call, used or not, and every reply lands in the
  window whole. The owner asked for a command-line client as a second way in. It is a thin client
  over the seat's own verbs, with the same key, the same row policies and the same plan then apply
  rule. A command costs nothing until it is run, its help is read from the seat itself, and a
  reply can go to a file, so an agent counts or filters a read before any of it enters the window.
  Step 1 builds nothing. It measures what the seat's connector costs a session today, so the rest
  is built on a number.
next: Step 2's deploy of the dev seat on the push slot, behind the second mend of punch list #484. Then steps 3 and 4 merge. Step 5 merges only after the owner's walk of the rebuilt write.
ask: owner · walk · Step 5 is rebuilt and held. Change the ask rule to a deny rule by your own hand, then run one write line in your own terminal against a made-up seat.
size: M as a train of six (XS · S · S · S · S · XS); left: the merges of steps 2 to 4 and one deploy, then the owner's walk of step 5, and step 6
blocker: Step 2 owes a deploy of the dev seat, behind the second mend of punch list #484 on the push slot. Step 5 is held for the owner's walk.
opinion: build — the owner said "Build it anyway" on 2026-12-02, after reading that both savings are small; its worth is a script or CI reading the seat, not room in a window
mockup: not required — a command line changes no screen. A sample session is on the card.
---

# A command line for the dev seat (#478)

Every name, company, address and number in the sample session is made up.

## The ask, in the owner's words

On 2026-12-02 (UTC), in the managing session of run 17:

> I have an idea for a punchlist card, since MCP take a lot of context room, why don't we offer CLI
> commands for the app ClickTooling as an alternative for an agent to communicate with the app. this
> could decrease the context burdon?

Asked whether the card should wait for the next run, the owner typed: "write it tonight".

## What is true today, read on `main` at `df24750f92`

### The seat

- The dev seat is one edge function, `supabase/functions/dev-mcp/index.ts`, at server version
  0.137.0. Its public address is `https://mcp.clicktooling.com/dev`. The `mcp-router` Worker in
  `scripts/cloudflare/` passes each call through.
- Its transport is plain JSON-RPC over one POST (`_shared/mcpJsonRpc.ts`). It answers
  `initialize`, `tools/list` and `tools/call`. It keeps no session and sends no stream. So a thin
  client is one POST for each command.
- The key rides in the `X-Dev-Token` header, or as a Bearer. The repo's `.mcp.json` reads it from
  the environment variable `PT_DEV_MCP_TOKEN`.
- The key resolves to a person in `dev_mcp_credentials`. The seat then reads as that person, under
  their own row policies. Every call is written to `dev_mcp_calls`.
- No script calls the seat today. Outside `.mcp.json` and the docs, no file names the key's
  variable. The one script named for the seat builds its catalog.

### What rides in the window

- The verbs are one list in `index.ts`, named `TOOLS`. A count of its name lines gives 209 verbs.
  Of those, 81 start with `plan_` and 81 with `apply_`.
- The list's source is about 235,000 bytes. `tools/list` answers with all of it in one reply. It
  has no paging.
- The seat's instructions are one string of about 31,000 bytes.
- These are sizes in the source, not what a session pays. The app this thread ran in loads the
  verbs' names alone and fetches a verb's shape when it is looked up. It also cut the seat's
  instructions short. Step 1 measures what really rides.

### The measurements so far

- The managing session measured the fixed floor that night, across every connector the account
  has. It read about 18,500 tokens of tool names and 8,100 of server instructions in each call.
- This thread's own usage reading at 14:26 UTC gave 20,377 tokens under *MCP tools*, of a window
  of 400,000. That is every connector together.
- The dev seat's own share is not measured. Nor is the weight of its replies.

### Help that cannot drift: the note was half right

The managing session's note said the help text should come from the seat's generated catalog,
`catalog.ts`. That file does not hold the verbs.

- `scripts/build-dev-mcp-catalog.mjs` writes `catalog.ts` from `src/types/database.ts`. It lists
  the database's tables, views and RPCs, and the edge functions' names. It serves `find_rpc`,
  `find_table` and `get_table`.
- A verb's name, its description and the shape of its arguments live in `TOOLS`. The seat serves
  them through `tools/list`.

So the client reads its help from the seat's own `tools/list` answer. It keeps a copy in a local
file under the server's version, and asks again when the version changes. No copy lives in the
repo, so nothing is hand-kept and nothing can drift.

### Plan then apply is the server's rule

- An `apply_` verb runs the plan's dry run again. It writes only when the call quotes the plan's
  hash (`_shared/devMcpWrites.ts`).
- The seat reads its call log before an apply, so one plan is applied once (`priorApply`).
- Neither rule knows what kind of client called. A command line cannot skip them, because it has
  no other road to the database.
- The hash belongs to the plan, not to a session. A plan made on the command line can be applied
  through the connector.
- Three plan verbs on a person's HR file can keep a plan on the server for a yes pressed later
  (`keep: true`, `list_kept_plans`, `drop_kept_plan`, punch list #315). No other verb can.

### What the seat does not say today

- `tools/list` does not say which verbs read and which write. The seat knows: `index.ts` calls
  `isWriteVerb` from `_shared/devMcpWrites.ts`. A client cannot learn it from the names. At
  least three verbs that change something start with neither `plan_` nor `apply_`:
  `revert_cost_batch`, `drop_kept_plan` and `mint_twin_setup_code`.
- The repo carries no `.claude/settings.json`. So no allow rule or ask rule for the seat's verbs
  is checked in. Whatever asks today lives in each account's own settings.

### The robots' seat

`twin-mcp` has its own `index.ts` and does not use the dev seat's handler. Its transport was not
read for this card.

## The design, and what the check changed

Each line of the managing session's notes is here with what the code said.

| The note | What the code says |
| --- | --- |
| One road, not two. A thin client over the seat's own verbs. | Holds. The seat is plain JSON-RPC over POST, so the client adds no server code for a read. |
| Help comes from `catalog.ts`. | Changed. `catalog.ts` is the database's names. Help comes from the seat's `tools/list`. |
| Output goes to a file or a pipe. | Holds. The seat caps a table read at 200 rows a call. The client can page a read and print one line. |
| It needs no connector. | Holds. It is one POST with one header. A script or CI can send it. |
| The plan step stays the safeguard. | Holds on the server. The asking changes shape. See below. |
| Step 1 is a measurement. | Holds. Two numbers are added to it: the seat's own share, and the weight of its replies. |
| It will not fix connectors no thread needs. | Holds. That is the hand-off prompt's job, not this card's. |

### Where the saving is likely to be

This is a guess for step 1 to prove or sink.

- **The floor.** Where the app loads names alone, the seat's floor is 209 names and its cut
  instructions. That saving is probably modest.
- **The replies.** A reply through the connector lands in the window whole. A reply to a file
  costs one line. A walker that reads a job, its bills and its clock rows pays for every row
  today. This is probably the larger saving.

If step 1 finds both small, the card is dropped and says so.

Step 1 did find both small. The owner was then asked "Card #478: drop it, now that the measurement found both savings small?" and answered **"Build it anyway"** (2026-12-02, about 20:12 UTC). So the card is not dropped, and no later reader drops it on the measurement.

### How the asking changes, and how the plan step stays the safeguard

Today each write verb is a tool of its own. The app can ask about `apply_job` by name, and the
person reads the verb and its arguments in the ask. Through a shell the app sees one command line.
Four things keep the safeguard.

1. **The server's rule does not move.** No write lands without the hash of a plan the server just
   ran again.
2. **The first word is the kind.** A command is `seat read <verb>`, `seat plan <verb>` or
   `seat write <verb>`. The client refuses a verb filed under the wrong kind. It learns each verb's
   kind from the seat, which step 2 adds to `tools/list`. So one rule allows every line that
   starts `seat read` or `seat plan`, and one rule asks on every line that starts `seat write`.
3. **A write takes a plan file and nothing else.** `seat plan` writes the verb, its arguments, the
   hash and the plan's words to a file. `seat write` takes that file's path. The agent cannot
   write what it did not plan, and the person who is asked can open the file and read it.
4. **The first version does not write.** It reads and it plans. An apply still goes through the
   connector, where the ask is by name, until step 5's walk has passed.

One thing is lost and the card says so. An ask on `seat write plans/plan_job-3f9a.json` shows a
path, where today's ask shows the arguments. The plan file's name carries the verb and the first
letters of the hash. Whether that reads well enough is the walk's question.

## Step 1, the measurement (2026-12-02, 19:10 to 19:30 UTC)

Made by the `estimator` thread of run 18. Nothing was built. Every figure is a count of tokens or
characters. No reply's words were read: the transcripts were counted by a script that prints sizes.

### The fixed floor, read from three live threads

`get_usage` gives a thread's window by kind. Everything but *Messages* is the floor: it rides in
every call whatever the thread does.

| Thread, when read | MCP tools | System tools | Memory files | System prompt | Skills | The floor |
| --- | --- | --- | --- | --- | --- | --- |
| `android`, 19:25 UTC | 18,138 | 16,483 | 15,476 | 14,286 | 6,105 | 70,488 |
| `estimator`, 19:10 UTC | 18,944 | 18,187 | 15,476 | 14,286 | 6,105 | 72,998 |
| `docs`, 19:25 UTC | 20,350 | 18,187 | 15,476 | 14,286 | 6,105 | 74,404 |

- The window is 400,000 tokens. The floor is 18 parts in a hundred of it.
- *MCP tools* is every connector together: six servers and 430 tools on this account. It grows as a
  thread looks up a tool's shape, which is why the three differ.

### The dev seat's own share of the floor

The app loads the seat's verbs by name alone and cuts its instructions short. Counted from the
seat's source at server version 0.137.0:

- 209 names with their prefix, one a line: 6,449 characters.
- The instructions as the app cuts them: 4,096 characters of the 30,728 in the source.
- Together 10,545 characters, which is **2,600 to 3,500 tokens** at four to three characters a token.

That is about **4 parts in a hundred of the floor and under 1 in a hundred of the window**. With
the seat off, a thread's floor would be about 67,000 to 71,000 tokens. That figure is worked out,
not read: see *What was not read*.

### The weight of the seat's replies

Every transcript of this account's threads on this repo from the last three weeks, 477 files:

- 130 threads called the seat. Together they made **753 calls**.
- The replies add up to 665,399 characters, about **166,000 tokens**. A reply is 884 characters on
  the average, about 220 tokens.
- A thread that used the seat paid about 1,300 tokens for its replies on the average.
- **The heaviest thread** made 123 calls and took 150,191 characters, about 37,500 tokens. The next
  took 138,580 characters over 38 calls. The third took 61,034. No other passed 23,000 characters.
- **The heavy replies are few and of three kinds.** One `get_bid` was 31,205 characters, about
  7,800 tokens. A person's HR file and its brief were 16,000 to 21,000. A run of `read_rows` adds up.
- **`whoami` is 3,600 to 5,200 characters a call**, about 1,300 tokens, and the seat tells every
  thread to call it first.
- The ten threads of run 18, twenty minutes in: 15 calls and 35,754 characters between them.

### What the numbers say

- **The floor.** A command line would take about 3,000 tokens out of a floor of 70,000. The rest
  of the floor is not the seat's: the other connectors' names, the memory files, the system prompt.
- **The replies.** A reply to a file would have saved tens of thousands of tokens in two or three
  threads in three weeks, and about a thousand in the rest. A thread's own messages run 80,000 to
  240,000 tokens, so in most threads the seat's replies are under one part in a hundred.
- **By this card's own rule** (*If step 1 finds both small, the card is dropped and says so*) both
  are small, and the card would be dropped. That was the owner's call, and they made it the same
  day: **"Build it anyway"**. The card is built by its steps.
- **Two mends inside the seat would save more, for every client.** A short `whoami`, and `get_bid`
  and the HR file answering a summary first with the whole on asking. They became punch list #484,
  where the owner left the HR file read whole.
- **What a command line still gives** has nothing to do with room: a script or CI can read the seat
  with no connector, and a read can be counted or filtered before it is looked at.

### What was not read

- **A fresh thread with the seat off.** The seat is a connector of the project (`.mcp.json`). The
  switch a thread has for one session's connectors works on the account's connectors only, and it
  is saved for the whole account, so trying it would have reached every thread of the run. A true
  reading needs a thread started in a folder with no `.mcp.json`, which is the owner's to start.
- **A thread before its first act.** The three readings were taken twenty to twenty-five minutes
  in. Only *MCP tools* and *System tools* move with work, and the lowest reading is the nearest.
- **A walker's thread.** Run 17's walkers ran on another account, whose transcripts this thread
  did not open. The two heaviest threads here are of the same kind: long reads of bids and people.
- **The seat's own answer to `tools/list`.** A read of it from a script hung past two minutes and
  was stopped. The sizes above are from the source on `main`.

## The plan, one PR a step

1. **Measure. Nothing is built. (XS)** Three numbers, each written on this card.
   - The fixed floor of a fresh session with the dev seat's connector on.
   - The same with it off. This thread's tool list names a switch for one session's connectors. It was not tried.
   - The tokens of the seat's replies in one recent thread's transcript, a walker's for choice.

   The card then says whether steps 2 to 6 are worth their cost.
2. **The seat says each verb's kind. (S) Built, v2.9225, server 0.140.0.** `tools/list` marks every verb as read, plan or write,
   from `isWriteVerb` and the verb's own entry. The protocol has a field for it. A test holds that
   no verb is left unmarked. This step owes a deploy of `dev-mcp`.
3. **The client, reads and help. (S) Built, v2.9233, behind step 2.** One plain Node file, `scripts/seat.mjs`, with no import
   outside Node. A fresh worktree has no packages until `npm ci`, and this thread's had none.
   - `seat verbs [word]` lists names with one line each.
   - `seat help <verb>` prints one verb's description and arguments.
   - `seat read <verb>` runs a read. `--out <file>` writes the reply and prints one line: the
     rows, the bytes and the path. `--count` pages a table read and prints the count alone.
   - The key comes from the environment. A key passed as a flag is refused, since a flag is kept
     in the transcript and the shell's history.
   - The argument parser and the one-line summary are pure functions with tests.
   - `docs/dev-mcp/README.md` gains a section for it.
4. **Plans. (S) Built, v2.9237, behind step 3.** `seat plan <verb>` prints the plan's words and its hash, and writes the plan
   file. An apply through the connector takes that hash as it does today.
5. **Writes, behind a walk. (S) Built, v2.9251. It failed its walk of the ask rule on 2026-12-02 and was rebuilt the same night on a deny rule and a person at a terminal. Held for the owner's walk.** `seat write <plan file>`. Before it merges, a walk in the app
   proves the ask rule on a plain line, a chained line and a piped line, with ZZ Test rows. If one
   line slips past the ask, the step is not merged and writes stay on the connector.
6. **The hand-off, and the second measurement. (XS)** `AGENTS.md` and the hand-off prompt say
   which threads start with the seat's connector off. Step 1's numbers are read again and written
   here. Then the card is retired.

## A sample session

A sketch. The real verbs' replies have their own shapes.

```console
$ seat verbs job
find_job     read    Find a job by its number, its name or its address
get_job      read    One job whole, with its money
plan_job     plan    Plan a new job, as the New Job form makes it
apply_job    write   Apply a planned job. Needs a plan file
4 of 209 verbs. `seat help <verb>` prints one verb's arguments.

$ seat read find_job text=Ridgeway --out jobs.json
3 jobs · 2,140 bytes · jobs.json

$ jq -r '.[] | [.number, .name, .stage] | @tsv' jobs.json
1042    Ridgeway Builders, 18 Alder Court      Rough-in
1043    Ridgeway Builders, 20 Alder Court      Top-out
1051    Ridgeway Builders, 5 Juniper Lane      Bid won

$ seat read read_rows table=clock_sessions job=1042 --count
412 rows

$ seat plan plan_job --json new-job.json
PLAN · nothing is written
  A new job, "ZZ Test, 7 Juniper Lane", for Ridgeway Builders
  hash 3f9a…c21b · plans/plan_job-3f9a.json

$ seat write plans/plan_job-3f9a.json
  (the app asks before this line runs)
WRITTEN · apply_job · job 1052 · plan 3f9a…c21b

$ seat read apply_job
Refused. apply_job is a write. Plan it first, then `seat write <plan file>`.
```

The agent's window holds eight short replies. The three jobs' rows and the 412 clock rows never
entered it.

## The five picks, answered

On 2026-12-02 at 19:20 UTC the managing session of run 18 passed on the owner's answer to all
five, in their words: "c. yes to all". Each pick below stands. The answer came before the owner
had read step 1's measurement, so it settles how the command is built and not whether it is.
That call was answered later the same day: "Build it anyway". It is in *Where it stands*.

| # | Question | The pick, answered yes | The other way, not taken |
| --- | --- | --- | --- |
| 1 | What is the command called? | **`seat`**. It names what it talks to, and the docs already say *the dev seat*. | `click`, after the app's name. Not `ct`: the robots' verbs use that for CountTooling. |
| 2 | Does the first version read only, or also plan and apply? | **It reads and plans.** An apply stays on the connector until step 5's walk passes. | Reads only, which is the smallest. Or all three at once, which puts a write behind an ask nobody has walked. |
| 3 | Where does it read the key from? | **The environment variable the connector already uses, `PT_DEV_MCP_TOKEN`.** Never a flag, never a file in the repo. | The Mac's keychain. Safer at rest, but CI and another machine cannot use it. |
| 4 | Does it live in this repo, or ship apart? | **In this repo, as one plain Node file under `scripts/`.** It moves with the seat it calls. | Its own package, so a machine with no clone can run it. Worth it when a second account asks. |
| 5 | Does the robots' seat, `twin-mcp`, get the same? | **Not on this card.** After the dev seat's second measurement, as a card of its own. | Both at once. The robots' seat has its own handler, so it is a second client in all but name. |

## Where it plugs in

- **Exists:** `supabase/functions/dev-mcp/index.ts` (`TOOLS`, `INSTRUCTIONS`, `SERVER_VERSION`),
  `_shared/mcpJsonRpc.ts`, `_shared/devMcpWrites.ts`, `dev_mcp_credentials`, `dev_mcp_calls`,
  `scripts/cloudflare/mcp-router.worker.js`, `.mcp.json`, `docs/dev-mcp/README.md`, the *dev-mcp*
  section of `docs/EDGE_FUNCTIONS.md`.
- **New:** each verb's kind in `tools/list` (step 2), `scripts/seat.mjs` and its tests (step 3),
  the plan file (step 4), the ask rule and its walk (step 5).
- **Not touched:** the database, the row policies, the Worker, and every verb's own code.

## How to verify

- **Step 1.** The two floors come from the usage reading of a fresh session, taken before its
  first act. The replies' weight comes from one thread's transcript.
- **Steps 3 and 4.** Every command was run on bare Node against a made-up seat on the builder's
  machine. Against prod, with a dev key, the verb list and one verb's help were read. A read and a
  plan against prod wait for step 2's deploy, since the client runs a verb only when the seat says
  its kind. A plan writes nothing, so no row is made.
- **Step 5.** ZZ Test rows only, each deleted before the walk ends. The walk tries the ask on a
  plain line, on two commands chained, and on a line piped into another.
- **The call log.** After each step, `dev_mcp_calls` shows the command line's calls under the same
  person and the same verbs as the connector's.

## Where it stands

Written on 2026-12-02 (UTC) at the owner's word. Step 1, the measurement, was made the same day and
is written above. Both savings read small. The five picks were answered the same day, yes to all.

**The owner then said "Build it anyway"**, asked whether to drop the card on the measurement. So the
card is not dropped. Its worth is a script or CI reading the seat with no connector, and a read
counted or filtered before it is looked at. It is not room in a window.

- **Step 2 is built.** The seat's `tools/list` marks every verb as a read, a plan or a write. It
  owes a deploy of the dev seat, and it stands behind the two mends of punch list #484, which bump
  the same server version.
- **Steps 3 and 4 are built**, each on the step below. `scripts/seat.mjs` lists the verbs, prints
  one verb's help, runs a read and runs a plan. They owe no deploy. Until step 2 is live the client
  refuses every read and every plan, since the seat does not yet say a verb's kind.
- **Step 5 failed its walk as first built, was rebuilt the same night, and is held.** The owner
  typed "I'll build it now with you" on 2026-12-02. `seat write <plan file>` was built behind an
  ask rule, and the owner added the three permission rules by their own hand, in the main
  checkout's `.claude/settings.json`. The lines were walked twice against a made-up seat, from a
  session already open and from a fresh one. **The app asked before no write line in either walk,
  the plain line included.** The owner's words were "No ask shown" and then "Pressed nothing". By
  this card's rule PR #10736 was closed.
- **The cause was then found with a probe a session can see.** A deny rule comes back to a session
  as a refused call, where an ask cannot be seen from inside. The owner added a deny rule on a
  harmless word to the main checkout's file and another to the worktree's own. The first was
  refused on a plain line, a chained line, a piped line, a line behind `NAME=value` and a respelled
  line. The second ran. So a session in a worktree loads the main checkout's file and not its own,
  it loads a change made while it is open, and a deny rule holds. The three rules were in force
  during both walks, and the ask rule still showed the owner nothing. Both sessions ran in the
  app's auto mode.
- **The rebuild, on the owner's "Yes, build that".** An ask rule cannot carry a write here, so
  point 2 of *How the asking changes* above is amended: one rule **denies** a session every line
  that runs `seat write`, and the write is the owner's to run. A session runs `seat plan` and hands
  over the line. At a terminal the client prints the plan in outline and waits for the first four
  of the hash. A line with no terminal, as a session's is, is refused before anything is sent. So
  the person asked now reads the plan's words, which the first design had lost.
- **What the walk is now.** The owner changes the ask rule to a deny rule by their own hand. A
  session then tries the write on a plain line, a chained line, a piped line and a respelled line,
  and each must come back refused. The owner runs one write line in their own terminal against a
  made-up seat and types the hash's first four. One session line that runs and the step is not
  merged. The half with ZZ Test rows on the live seat waits for step 2's deploy.
- **Step 6** follows the deploys: the hand-off's words, and step 1's numbers read again.
- **Where the build differs from the plan above.** A count pages a table by a column that never
  repeats, since the seat's table read takes no offset. A plan file goes to a folder git ignores,
  since a plan can hold a person's facts. A plan kept on the server for a yes is refused by the
  client and stays the connector's, since it is a row. A plan file is stamped once it is written,
  so the same line run twice writes once.
