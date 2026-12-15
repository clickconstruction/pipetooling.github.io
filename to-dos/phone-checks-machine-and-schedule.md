---
name: Check machine labels and schedule text drafts on a phone
number: 514
group: close
status: Both changes are live as of 2026-12-14. The physical checks are still open.
summary: >
  A helper needs to confirm which machine checks open from a label. A dispatcher needs to
  compare both schedule previews with the phone’s message composer, without sending a text.
next: Use only designated test equipment. Record the permitted scan, blocked scan and two native text drafts separately. Leave each unconfirmed check open.
ask: dev · walk · Can a helper open only the permitted machine check, and do both schedule links open correctly in a phone draft with no recipient?
size: XS
blocker: A helper with two labels for designated test machines and a dispatcher with a phone and a test schedule.
ver: v2.9739 · v2.9745
mockup: not required — real camera and messaging app handoffs
---

# Two phone checks after the December 14 release

## Machine labels · [#11347](https://github.com/clickconstruction/pipetooling.github.io/pull/11347) ([v2.9739](../docs/recent-features/v2.9739.md))

**Use only designated test machines.** Opening an assigned machine can start an unfinished inspection even without submission. Do not sign or submit anything. All signed-in roles keep their existing machine access.

- [ ] **Permitted label.** Use the helper’s phone camera to scan the assigned test machine. Sign in as the helper if prompted. Confirm the right machine and inspection screen. Leave the inspection unsigned and unsubmitted.
- [ ] **Blocked label.** On the same phone, scan a second test machine outside the helper’s access. The first machine must disappear. Confirm the prompt to ask Dispatch. No inspection or equipment creation form should open.

## Schedule text · [#11355](https://github.com/clickconstruction/pipetooling.github.io/pull/11355) ([v2.9745](../docs/recent-features/v2.9745.md))

Use a test schedule. In Schedule → ⋯ → Share schedule → **Text**, select a date. For each mode, use **Open messages…** and compare the date, text and full link in the phone’s messaging app with the preview. Confirm the recipient field is blank and cancel each draft without sending. Test the preview links separately in a browser with test accounts.

- [ ] **Their own schedule.** After sign-in, confirm the link opens the selected day and shows only the signed-in person’s assignments.
- [ ] **Dispatch board.** Confirm the link preserves the week, selected day and day view. Only staff with Dispatch access should see the board. Check that **Copy text** matches the preview.

Record the phone type and a separate result for each scan and each draft, including the link and access checks. Leave out phone numbers, real links and customer data. Keep the card open until all four checks pass.
