---
name: "Messages: a text with the short estimate link opens its estimate"
number: 512
group: ready
status: written 2026-12-13 from the slip card #281 named when it closed · nothing built
summary: >
  A text that carries an estimate's accept link draws a door to that estimate on the Messages
  thread. The door reads the long link's token alone. Since v2.6678 the Tell the customer sheet
  sends the short link, my.clickplumbing.com/e/<code>, so the texts the office sends today draw
  no door. The What went card and the job tie already read the short link (v2.6725).
next: Build it, one small PR, client only. No call is open.
size: S
blocker: none
mockup: not required — the door is drawn today on a text with the long link; this card makes the same door appear on a text with the short one
opinion: build — the read it needs exists and is tested
---

# Messages: a text with the short estimate link opens its estimate

Written 2026-12-13, hand-off run 36, when punch list #281 (the estimate text's short link) was retired. That card's last line named this slip as *not on this card*, and the person's pick on its retire call was a card of its own for it.

## What is there today

- The door on a text (v2.5706, punch list #139 PR 14): `src/lib/messages/estimateDoorIo.ts` hashes each accept token it finds in a text (`acceptTokensIn`) and reads `estimates` by `public_token_hash`. The pure tie is `textDoorsFrom` in `src/lib/messages/estimateDoor.ts`.
- The short link (v2.6677 and v2.6678): the text carries `https://my.clickplumbing.com/e/<code>`, a share link whose hash is kept in `estimate_share_links.token_hash`, never in `public_token_hash`.
- The What went card and the job tie read both shapes since v2.6725: `acceptLinkTie.ts` reads the code off `/e/<code>`, and `shareLinkHashesIo.ts` reads the share hashes, a read the office already has.

So a text sent since v2.6678 draws no door on its thread.

## The plan

One PR. The door's read takes the short link's code beside the accept token, hashes it the same way, and reads `estimate_share_links` for the estimate it names, as `textsCarryingLink` does. A share link that has run out draws no door, as a dead accept link draws none today.

## How to verify

1. Kernel tests for both link shapes on `textDoorsFrom` and its read.
2. On a ZZ Test estimate, send the text to a test number and open the thread on Messages. The text draws the door, and the door opens that estimate.
3. A text with the long link still draws its door.
