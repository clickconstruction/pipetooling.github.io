---
name: "Lien release: what opens it once a payment is in"
number: 477
group: waiting
status: asked 2026-12-02 by the owner in two answers · the code read the same day · the card written with five calls and a pick on each · nothing built · every call is open
summary: >
  The owner asked what stands between a paid lien and its release. Today the Release of record
  tab opens at once on cash, on a card and on a transfer. On a check it waits for the bank to
  clear it. Only a leader, a controller or a dev may let it go sooner. The owner then said two
  things. The office should be able to confirm the funds too. And perhaps a release should open
  by itself once the funds have landed, with a week's wait on a check, because checks have
  bounced. The app cannot release a lien by itself. The paper is signed before a notary and
  recorded at the county by hand. So this card asks what should happen by itself, how the app
  knows funds have landed, what a check waits for, and who may still open it sooner. Five calls
  are open. Nothing is built until they are answered.
next: Put the five calls to the owner, each with its pick. Build nothing before the answers.
size: M once answered (one migration for the roles and the wait, the tab and Payoffs in the client)
blocker: The owner's answers to the five calls.
opinion: decide first — two of the owner's sentences point different ways, and the change moves a rule of theirs that the database enforces
---

# Lien release: what opens it once a payment is in (#477)

## The owner's words

Asked whether an early release should keep waiting for a leader, a controller or a dev, or whether the office should confirm the funds too, on 2026-12-02:

> RL Let the office confirm the funds too

Then, the same day:

> Regarding the lien desk, once the funds have landed perhaps it should auto release? and for cheques, perhaps it should be after a waiting period of 1 week because we've had a lot of people bounce cheques on us

*Perhaps* is the owner's word. The second answer is a thought to shape, not a decision. Together the two make one question: what opens a release once a payment is in.

## What the app does today

- **The road.** A filed lien's release is made on the Lien window's **Release of record** tab: **Print for notarization**, **Download PDF**, **Save release record**. After the county records it, the day and the release's own number go in **The county's stamp**. Payoffs on the Lien desk walks the same lien through five stops.
- **Money holds the tab.** While the job's sent bills still owe, the three presses are grey. While the bills read paid by a check the bank has not cleared, they are grey too (`releaseMoneyGate` in `lienReleaseOfRecord.ts`).
- **How the app knows a check cleared.** It reads the bank's own check deposits (`mercury_transactions`, `checkCleared.ts`). The answer is one of cleared, posted, at the bank, no deposit found, came back, or unread. The bank is asked only about a check of the last sixty days.
- **Every other way of paying opens the tab at once.** Cash, a card and a transfer read *Paid* with their day and no wait. A job with nothing open and no payment at all reads *The bills read paid.* too (finding 810 of run 17).
- **Who may open it sooner.** One list, a leader, a controller and a dev (`EARLY_ON_CHECK_ROLES`). It gates three things: **Release it anyway…** before a check clears, **Release it anyway…** with money still open, and Payoffs' **The bank confirmed the funds ›**. The database refuses all three writes from anyone else (the trigger of v2.8742). These are the owner's own answers of 2026-11-25, 2026-11-27 and 2026-11-28.
- **The office.** In the code the office is a dev, a leader, an assistant and a controller. So *let the office confirm the funds too* adds the assistant, and no one else.
- **A check that comes back.** A saved release then reads *Do not record this release.* A recorded one reads *The county's record stands. Ask counsel.* (`payoffReturned.ts`).
- **The ten days.** A release is due ten days after a written request (Tex. Prop. Code § 53.152(a)). Payoffs and the Board count them since v2.9156.
- **No To do row.** A paid lien that owes its release has no row in the desk's To do list today. A walker saw this on 2026-12-02 (finding 824). A PR that adds the rows is open and held.

## The five calls

**Call 1. What "auto release" means.** The app cannot release a lien. A person signs the paper before a notary and the county records it. What the app can do by itself once funds are in:

- (a) open the three presses with no word from anyone;
- (b) put a row in To do, *Make the release ›*, and count it on the tab;
- (c) draft the release so the paper is ready to print;
- (d) tell someone, on the Dashboard or by a message.

Pick: (a) and (b). They are what the owner's sentence asks for and they send nothing. (c) saves a row nobody chose to make, and a saved release cannot be corrected today. (d) can follow once (b) is in use.

**Call 2. How the app knows funds have landed.** By the way it was paid:

| Paid by | What the app knows today | What it would need |
|---|---|---|
| Cash | the payment row's day, typed by the office | nothing, or a person's word that it was deposited |
| Card | the payment row; a Stripe bill knows it was paid | nothing |
| Bank transfer | the payment row; the bank's row when it is linked | nothing when linked; else the office's word |
| Check | the bank's deposit row and its state | the wait of call 3 |
| Nothing recorded, nothing open | reads paid today (finding 810) | a payment on the job before any release |

Pick: a release opens by itself only on a payment row. A job with no payment never reads paid. Cash and a transfer with no bank row open at once, as today.

**Call 3. Checks.** The owner's thought is a week's wait. Three ways to count it:

- (a) seven days from the check's day on the payment row;
- (b) seven days from the day the bank shows the deposit;
- (c) the bank's own cleared day, as today, with seven days as the least wait.

In each, a check marked as come back holds the release, whatever the day. Pick: (b). A check sitting in a drawer starts no clock, and a deposit the bank later sends back is caught by the mark. Say also whether a leader, a controller or a dev may still open it sooner with a typed reason (pick: yes, as today).

**Call 4. The office's funds word.** With calls 1 to 3 built, a release on a check opens by itself after the wait. The funds word is then only the way round the wait. Does the assistant get it? Pick: yes, as the owner's first answer says, with the name and the day kept as today. **Release it anyway…** with money still open stays with the three. The two share one list in the code and can be parted, with one migration.

**Call 5. The wait against the ten days.** A fact to weigh, not advice. The ten days run from a written request for the release. A seven-day wait on a check takes seven of them when the request and the check arrive together. The desk already shows the release's due day. Pick: keep the wait, and let Payoffs say so in one line when the wait ends inside three days of the due day, so a person can ask the bank or the attorney.

## What it would take

- One migration: the roles the trigger lets through for the funds word, and nothing else in the database if the wait is counted in the client from the bank's rows.
- The client: the tab's gate, Payoffs' card and its press, the To do row.
- `ACCESS_CONTROL.md`: the rule of 2026-11-25 changes, on the owner's answer of 2026-12-02.
- A look on a ZZ Test lien. The owner allowed one on 2026-12-02 for the release road.

## Not in this card

- The faults found on the release road on 2026-12-02 (findings 808 to 821). Each is its own change.
