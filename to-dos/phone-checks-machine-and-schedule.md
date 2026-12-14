---
name: Check machine labels and schedule text drafts on a phone
number: 514
group: close
status: Both changes are live as of 2026-12-14. The physical checks are still open.
summary: >
  A helper needs to confirm which machine checks open from a label. A dispatcher needs to
  compare both schedule previews with the phone’s message composer, without sending a text.
next: Record each phone result separately. If one passes, keep the other check open until confirmed.
ask: dev · walk · Can a helper open only the permitted machine check, and do both schedule links open correctly in a phone draft with no recipient?
size: XS
blocker: A helper with two test labels and a dispatcher with a phone.
ver: v2.9739 · v2.9745
mockup: not required — real camera and messaging app handoffs
---

# Two phone checks after the December 14 release

## Machine labels · [#11347](https://github.com/clickconstruction/pipetooling.github.io/pull/11347) ([v2.9739](../docs/recent-features/v2.9739.md))

The approved rule covers all signed-in roles within their existing machine access. The tests covered routing and denied access. A real scan is still owed.

- [ ] On a helper’s phone, scan a test label they can access. Sign in if prompted. Check the machine identity and inspection screen. Do not submit the check.
- [ ] Scan a test label outside that helper’s access. The first machine must disappear. Confirm the prompt to ask Dispatch and no inspection or equipment creation form.

## Schedule text · [#11355](https://github.com/clickconstruction/pipetooling.github.io/pull/11355) ([v2.9745](../docs/recent-features/v2.9745.md))

Browser checks covered the draft, date, copy fallback and sign-in return. They stopped before the native messaging app. Use a test schedule and cancel each draft without sending.

- [ ] In Schedule → ⋯ → Share schedule → Text, choose a date and **Their own schedule**. Press **Open messages…**. Check the draft against the preview, including the selected day. Leave the recipient blank.
- [ ] Repeat for **Dispatch board**. Confirm the entire link survives, including the week, day and day view. Leave the recipient blank. Confirm **Copy text** matches the preview.
- [ ] Open the preview links directly in a browser using test accounts. Check that the personal link shows only the signed-in recipient’s assignments and the board still requires Dispatch access.

Record the phone type and pass or failure for each section, without phone numbers, real links or customer data. Retire the card only after both checks pass.
