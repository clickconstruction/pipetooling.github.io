---
name: "The dev seat answers short first: whoami, the bid read and the HR file read"
number: 484
group: ready
status: asked and answered 2026-12-02 (UTC) by the owner, "s6-2 yes" · mend 1, a short whoami, built as v2.9220 and live as server 0.138.0 · mend 2, short first on the bid read and the HR file read, built as v2.9307 and live as server 0.139.0 · a fault found on its read-back, detail read only as a boolean, mended as v2.9315 and waiting for its deploy
summary: >
  The dev seat is how an agent reads the app. Three of its replies are heavy, and every reply
  lands whole in the agent's window. The measurement on punch list #478 found them: whoami, which
  the seat tells every thread to call first, was about 1,300 tokens a call. One bid read was about
  7,800 tokens. A person's HR file and its brief were 4,000 to 5,000. This card makes each answer
  short first, with the whole reply on asking. It saves room for every client of the seat, the
  connector and any command line alike. No verb is added, no row rule moves, and nothing a key
  can read or write changes.
next: The deploy of v2.9315 at its merge, and get_bid with detail read whole through the seat. Then the card retires.
ask: owner · look · Mend 2 changed what the bid read and the HR file read answer first. Say so if a part you read every time ended up behind the asking.
size: S as two mends (XS · S); left: the deploy of v2.9315
blocker: v2.9315 owes a deploy of dev-mcp at its merge.
mockup: not required — the seat has no screen. The replies are shown below in words.
---

# The dev seat answers short first

## The ask, in the owner's words

Put to the owner on 2026-12-02 as the second call of sheet 6, beside the question of whether punch list #478 is dropped:

> Two mends inside the dev seat would save more, for every client, and are on no card: a shorter `whoami`, about 1,300 tokens a call, and a summary first from `get_bid` and the HR file read. The pick is to write them as one small card and build them.

The owner's answer, typed to the managing session of run 18: **"s6-2 yes"**.

## What was measured

From punch list #478's step 1, read on 2026-12-02 over 477 transcripts of three weeks:

- 130 threads called the seat, 753 calls in all. A reply is about 220 tokens on the average.
- `whoami` was 3,600 to 5,200 characters a call, about 1,300 tokens, and the seat tells every thread to call it first.
- One `get_bid` reply was 31,205 characters, about 7,800 tokens.
- A person's HR file and its brief were 16,000 to 21,000 characters.

So the weight sits in three replies. The rest of the seat's replies are light.

## The rule both mends keep

- **Short first, whole on asking.** The short reply says what it left out and names the call that answers it. Nothing is hidden: the same key reads the same rows either way.
- **No new verb and no new way to write.** Each mend is an argument on a verb that exists.
- **The whole reply stays as it was**, so a script that needs it asks once and reads what it read before.

## The plan, one PR a mend

| Mend | What | Size |
|---|---|---|
| 1 — **built, v2.9220** | **A short `whoami`.** The reply counts the write verbs and the tables the door never reads, and gives the write rule in one line: under 700 characters. `whoami { detail: true }` answers the whole reply as it was. Server 0.138.0, deployed and read back on 2026-12-04. | XS |
| 2 — **built, v2.9307** | **Short first on the bid read and the HR file read.** `get_bid` answers the bid's row without its empty columns, the header, `totals` and a count of each list. `get_case_brief` answers the person, the reading rules, the manifest, what could not be read, the counts and the first lines of the Agent notes. `get_person_file` answers `brief`, the short reply it already had. `detail: true` answers each whole reply as it was, and `parts` on the first two adds named blocks. Server 0.139.0, deployed and read back on 2026-12-04. | S |

## What mend 2 picked

The parts of each short reply were settled from the heavy replies, as the plan said. One `get_bid` was read on 2026-12-04 on a bid of 44 count rows: 63,477 characters, with 23,286 in the count rows, 21,122 in the pricing assignments, 11,083 in the submission ledger and 3,720 in the bid's own row, 80 of whose 110 columns were empty. Three picks came out of it. Nobody has looked at them yet, and one later PR undoes any of them.

- **The bid read counts the six lists it holds.** The plan named count rows, pricing lines and takeoff lines. The reply holds no takeoff lines. It holds count rows, pricing assignments, versions, sends, the submission ledger and the account strip, and each is counted.
- **The short brief keeps the Agent notes' first lines and leaves the summary's text behind the asking.** The manifest is whole in both, since the rule of v2.7651 is that it is never shortened.
- **The file read takes `brief` as its default.** It is the short reply the verb has had since server 0.63.0, not a new and shorter shape.

## Read back on 2026-12-04

Mend 2 was deployed at 09:14 UTC as version 510 of `dev-mcp`, and `whoami` answered `pipetooling-dev-mcp 0.139.0`. On a ZZ Shadow bid of 44 count rows, `get_bid` answered the six counts in about 3,000 characters where it had been 63,477. On a ZZ Test person, `get_case_brief` answered the person, the rules, the manifest and `more`, and `get_person_file` said "Short first".

One fault came out of it. A session that had connected before the deploy sent `detail: true` as the word "true", and the seat read only the boolean, so the whole reply could not be had from that session. v2.9315 (server 0.140.0) reads the word too, and reads `parts` as a list or as words.

## Left to do

- **The deploy of v2.9315.** After its PR merges: `bash scripts/deploy-functions.sh dev-mcp` from `main`, then `whoami` answers `server: pipetooling-dev-mcp 0.140.0`.
- **The whole bid read through the seat.** `get_bid { detail: true }` answers `count_rows` whole from a session that connected before the deploy.
- **Then the card retires**, in a PR of its own.

## How to verify

- `npx vitest run src/lib/devMcp/devMcpWhoami.test.ts` holds the short `whoami` under 700 characters with every real write verb, and the whole reply as it was.
- `npx vitest run src/lib/devMcp/devMcpShortFirst.test.ts` holds the three short replies, the whole ones behind `detail: true`, and the refusal of a block a verb does not have.
- After the deploy, the read-back above through the connector.
