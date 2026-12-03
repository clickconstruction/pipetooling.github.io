---
name: "The dev seat answers short first: whoami, the bid read and the HR file read"
number: 484
group: ready
status: asked and answered 2026-12-02 (UTC) by the owner, "s6-2 yes" · mend 1, a short whoami, built as v2.9220 and waiting for its deploy · mend 2, summary first on the bid read and the HR file read, not built
summary: >
  The dev seat is how an agent reads the app. Three of its replies are heavy, and every reply
  lands whole in the agent's window. The measurement on punch list #478 found them: whoami, which
  the seat tells every thread to call first, was about 1,300 tokens a call. One bid read was about
  7,800 tokens. A person's HR file and its brief were 4,000 to 5,000. This card makes each answer
  short first, with the whole reply on asking. It saves room for every client of the seat, the
  connector and any command line alike. No verb is added, no row rule moves, and nothing a key
  can read or write changes.
next: Mend 1's deploy of dev-mcp at its merge, with the push slot, and its read-back. Then mend 2.
ask: owner · look · Mend 2 changes what the bid read and the HR file read answer first. Say so if a part you read every time ends up behind the asking.
size: S as two mends (XS · S); left: the deploy of mend 1, and mend 2
blocker: Each mend owes a deploy of dev-mcp, one at a time on the push slot.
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
| 1 — **built, v2.9220** | **A short `whoami`.** The reply counts the write verbs and the tables the door never reads, and gives the write rule in one line: under 700 characters. `whoami { detail: true }` answers the whole reply as it was. Server 0.138.0. It owes a deploy of `dev-mcp`. | XS |
| 2 | **Summary first on the bid read and the HR file read.** `get_bid` answers the bid's head, its money and a count of each long list (count rows, pricing lines, takeoff lines), and the lists come on asking. The HR file read (`get_person_file`, `get_case_brief`) is read first to see what its short reply already leaves out, since it shortens a large file today. The parts kept in the short reply are settled from the heavy replies themselves before anything is written. It owes a deploy of `dev-mcp`. | S |

## Left to do

- **Mend 1's deploy.** After its PR merges: `bash scripts/deploy-functions.sh dev-mcp` on the push slot, then a read-back: `whoami` answers `server: pipetooling-dev-mcp 0.138.0` with `writes.verbs` as a number, and `whoami { detail: true }` names the verbs.
- **Mend 2.** Not started.

## How to verify

- `npx vitest run src/lib/devMcp/devMcpWhoami.test.ts` holds the short reply under 700 characters with every real write verb, and the whole reply as it was.
- After the deploy, the read-back above through the connector.
