---
name: "The dev seat answers short first: whoami, the bid read and the HR file read"
number: 484
group: ready
status: asked and answered 2026-12-02 (UTC) by the owner, "s6-2 yes" · mend 1, a short whoami, built as v2.9220 and waiting for its deploy · mend 2, the bid read, built as v2.9236 and waiting behind mend 1 · mend 2, the HR file read, waits on the owner's call
summary: >
  The dev seat is how an agent reads the app. Three of its replies are heavy, and every reply
  lands whole in the agent's window. The measurement on punch list #478 found them: whoami, which
  the seat tells every thread to call first, was about 1,300 tokens a call. One bid read was about
  7,800 tokens. A person's HR file and its brief were 4,000 to 5,000. This card makes each answer
  short first, with the whole reply on asking. It saves room for every client of the seat, the
  connector and any command line alike. No verb is added, no row rule moves, and nothing a key
  can read or write changes.
next: Mend 1's deploy of dev-mcp at its merge, with the push slot, and its read-back. Then the bid read's. The HR file read waits on the owner's call.
ask: owner · decide · Should the HR file read answer its brief first, with the whole file on asking? The pick is yes, and the case brief stays as it is.
size: S as two mends (XS · S); left: the two deploys, and the HR file read on the owner's call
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
| 2, the bid read — **built, v2.9236** | **`get_bid` answers short first.** The row, the header, the totals, the versions and the strip stay whole. Each of the four long lists (`count_rows`, `pricing_assignments`, `sends`, `submission_ledger`) answers as its count. `parts` answers the lists named whole and `detail: true` every list. The totals are worked out from every row whatever is asked. Server 0.139.0. It owes a deploy of `dev-mcp`, after mend 1's. | S |
| 2, the HR file read — **waits on the owner** | `get_case_brief` is already the file's summary: its manifest is never shortened, and it carries the reading rules and the receipt. `get_person_file` has `brief` and answers whole unless it is asked. These files are read for legal matters, so which reply comes first is the owner's call and nothing is built on a guess. | XS |

## Left to do

- **Mend 1's deploy.** After its PR merges: `bash scripts/deploy-functions.sh dev-mcp` on the push slot, then a read-back: `whoami` answers `server: pipetooling-dev-mcp 0.138.0` with `writes.verbs` as a number, and `whoami { detail: true }` names the verbs.
- **The bid read's deploy.** After mend 1 is live and this PR merges: the same deploy on the push slot, then a read-back: `whoami` says 0.139.0, `get_bid` on a ZZ Test bid answers `count_rows: { rows: n }` and `more`, and `get_bid { detail: true }` answers every list.
- **The HR file read, on the owner's call.** Three ways were put to them on 2026-12-02. A, the pick: `get_person_file` answers its brief unless `brief: false`, says so at the top, and `get_case_brief` is not touched. B: leave both as they are. C: shorten the case brief too, which is not the pick, since its manifest is how a reader shows what it read.

## How to verify

- `npx vitest run src/lib/devMcp/devMcpWhoami.test.ts` holds the short reply under 700 characters with every real write verb, and the whole reply as it was.
- `npx vitest run src/lib/devMcp/devMcpComposites.test.ts` holds the short bid reply, a part asked for, `detail`, a failed list and an unknown part.
- After each deploy, its read-back above through the connector.
