---
name: "People, Users on a phone"
number: 522
group: close
status: asked 2026-12-24 · PR 1, the row's ⋯ and its sheet, in v2.9876 on claude/users-on-a-phone-280af7 · PR 2, the Account and Sites lenses and the Pay lens's filter chips, in v2.9888 on claude/users-lenses-on-a-phone · PR 3, the list's fingertip presses and the fold of empty groups, in v2.9897 on claude/users-phone-shell · all three open, none merged
summary: >
  On a phone People, Users offered less than a desk. A row dropped the email and phone links, the active
  projects, each need and the hours queue. The row's menu and Imitate sat behind a left swipe nothing showed.
  The Account and Sites lenses were at a desk alone, and the Pay lens had no filter chips. This card gives a
  phone each of them, with the rows and sheets punch list #516 made.
next: The owner's look on a real phone, then the three merges in order.
size: M as a train of three (M · M · S)
blocker: A look on a real phone. No session on the build machine can sign in.
mockup: not required — the rows and the sheets are the Pay lens's from v2.9838, which punch list #516's mock-up drew
---

# People, Users on a phone

Written 2026-12-24. One of five cards cut from an audit of People on a phone that day, at 693fd6bcfb. The others are Hours, Subs, the small pay fixes and the wide tables.

## The ask

From the session that ran the audit, on the owner's word that a phone offers what a desk offers under People:

> Give People → Users on a phone back what the desk has. This is the clearest case under People of a desk feature that is simply absent on a phone.

## What the audit found

- `usersTabLensesFor` gave a phone Contact, and Pay with pay access. Account and the dev's Sites were at a desk alone (v2.9838 chose that).
- The Pay lens on a phone left out the filter chips, so no filter picked on Contact could hide a person there.
- A phone's row showed an hours count and *Needs you N* and nothing to press. The desk's row has the email and phone links, the active projects, a cell per need and the hours queue.
- The line that counts roster records with no users row was not drawn. **+ Add to roster** was hidden when **+ Hire** was offered.
- Imitate and the row's ⋯ menu needed a left swipe, with no visible cue.

## The decision

- A desk draws as it did. No migration and no edge function.
- The row keeps its tap: it opens the desk (the owner's pick of v2.3185). The swipe stays.
- What the row dropped goes in one sheet behind a visible ⋯, on `PhoneSheet`. The swipe's More opens the same sheet, so there is one menu and not two.
- The Account lens is rows that open a sheet, as the Pay lens is. A value the desk changes in place is changed in place there, with Keep and Cancel.
- Sites is offered to a dev on a phone. It holds two short facts a person and changes nothing, so it reads as rows.
- A filter is the lens's own on a phone. Changing the lens goes back to Everyone, so the chips can stay on Pay and no filter picked elsewhere hides a person.

## The plan

| PR | What | Where |
|---|---|---|
| 1 | The row's ⋯, the sheet, the hours count as a press, the Away rows, the stray line and + Add to roster | `UsersTabPhoneRow.tsx`, `UsersTabPhoneRowSheet.tsx`, `UsersTabAwayGroup.tsx`, `PeopleUsersTab.tsx` |
| 2 | Account and Sites on a phone, the Pay lens's filter chips | `lib/people/usersTabLens.ts`, `UsersTabAccountPhone.tsx`, `UsersTabSiteCells.tsx`, `PeopleUsersTab.tsx` |

| 3 | The list around the rows: every press a fingertip tall, the groups that hold people first, the empty ones folded | `PeopleUsersTab.tsx`, `lib/people/usersTabPhone.ts`, `UsersTabPhoneRow.tsx`, `UsersTabAwayGroup.tsx` |

Each PR is stacked on the one before: all three change `PeopleUsersTab.tsx`. Merge them in order.

PR 3 came from the owner's question on 2026-12-25, *is this the best we can do on mobile?* The three PRs were run together in a sealed frame at 375 × 812. The row's sheet read right. The list around it had 31 of 45 presses under 40 px, and six cards for groups with nobody in them filled the first screen.

## Still at a desk, and why

- The tags panel's label catalog under the roster is a wide table. It is a dev's and the owner's tool, and it is not in this card.
- Archived's two tables scroll sideways on a phone. They are short, and each row has one press.

- The Account and Pay lenses' rows have no ⋯. A row there opens its own sheet, and the row's menu is one lens away on Contact.
- The exact time of a last sign-in is a hover at a desk. A phone reads the day count alone.
- A role is changed on the desk at both widths. The Account sheet reads it and says so.

## How to verify

At 375 × 812, on People → Users, signed in as a dev and then as an assistant.

- Every row ends in ⋯. A press opens the sheet with no swipe first, and the row's tap still opens the desk.
- **Call** opens the dialer and **Email** opens mail.
- A person with hours waiting: the count on the row opens their queue.
- A swipe that starts on the ⋯ or on a count still slides the row, and does not press what it started on.
- A long name with both counts on the row: the name shortens and nothing runs past the card.
- As a dev, **Imitate** is in the sheet. As an assistant it is not.
- The first screen holds people. The groups with nobody in them are one line under the list, and it opens to a line each with **+ Add** and **+ Hire**.
- The search, **+ Hire**, the ⋯ beside it, every filter chip and a group's **+ Add** each take a fingertip.
- The lens switch has Contact, Account and Pay, and Sites for a dev. Four lenses fit the width of the screen.
- **Account**: a row reads the role and the sign-in. Its sheet changes **Training mode** only on **Keep**. Your own row has nothing to change.
- **Pay**: the chips are there. Pick **No login** on Contact, go to Pay, and Pay is on **Everyone**.
- **Sites**, as a dev: each person has CountTooling and TakeoffTooling under their name, and nothing runs past the card.
