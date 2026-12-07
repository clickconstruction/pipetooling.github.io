---
title: see what a sub put on a signed form and open the PDF
category: Office
roles: dev, master_technician, controller
keywords: W-9, signed form, form answers, open PDF, social security number, EIN, sensitive, compliance, contracts
order: 78
---
A sub fills a form like the W-9 on the signing page. The answers land on the form itself, and the office can read them.

A sub is a subcontractor. The W-9 is the tax form that carries their taxpayer number. The office sees two things. The plain answers sit on the record. The roles allowed can also open the signed PDF.

## The record

You open the {{chip:green|signed}} document on **People → Contracts** as usual. A form shows a **Form answers** card in place of contract text. The card holds:

- Every answer the signer typed or ticked, labelled the way the form labels it, in the form's order.
- A choice list shows as one line with what they picked. The W-9's tax classification is one.
- **Sensitive answers** show only their last four, tagged *in the PDF only*. That means a Social Security number or an EIN, the employer tax number. The full number is not stored on the record anywhere.
- Where it came from: *filled on the signing page* or *keyed in from paper*.

The same document on the **Person Desk** paperwork list ends in *· form*. So a filled W-9 reads differently from an uploaded link.

## Open the signed PDF

You press {{button:outline|Open signed PDF}}. It fetches the filled, flattened form and opens it in a new tab. Flattened means the answers are baked into the page. It is exactly what the signer saw, with their signature and date on the line. The link works for five minutes.

:::example Who can open it
Devs, controllers, and pay-approved leaders. Assistants can see the record and the last-four hints but get a clear "not allowed" message on the button. Every open is logged with who and when.
:::

Print from the browser when the IRS or a builder needs a hard copy. Never forward the PDF by email. If someone needs the number, they open the PDF themselves.

## See what the signer changed

Sometimes we fill a form in ahead, from what we know of them. The signer can change any of it.

On those forms, each answer on the **Form answers** card ends in a few small words.

- *as we sent it*: they left our value as it was.
- *they changed it*: they typed over what we sent.
- *they typed it*: we sent nothing for that line.

A form we sent with nothing filled in has no such words. Neither does a form signed before this was added.

## Keep what an outside company told us

Some forms ask an outside signer about themselves. They may give a mailing address, a phone, an email or a title. Under **Form answers**, the card **Their details and our records** sets each answer beside what we have.

The paper was sent to a record, so that is the record the card reads. Each line ends in one of four words.

- {{chip:green|new}}: we had nothing. It is ready to add.
- {{chip:gray|same}}: nothing to do.
- {{chip:yellow|differs}}: it waits for you. Press {{button:outline|Keep ours}} or {{button:outline|Use theirs}}.
- {{chip:gray|stays on the paper}}: the record has no place for it. A legal name is one, since our name for them does not change.

The button says what it will do, such as {{button:blue|Add 2 details}}. It adds every new line, and each line where you pressed **Use theirs**. Nothing is saved before that press.

A line that could not be added stays on the card with the reason. The others are still added.

When they are on no list yet, the card looks for them on file. It looks for the email they wrote, then for their phone.

A match is named on the card, with the company it is at. Press the button beside it, such as {{button:outline|Add to Harbor Line Supply}}. They join that company and the paper comes with them. The card then sets their answers beside that record.

Nothing is tied until you press. A name that only looks alike is never a match.

With no match, or when none of them is right, press {{button:outline|Add to a list}}. Add them, open the record again, and their details can be kept.

The card is for the office. An estimator does not see it. A number that is kept hidden never shows here. It lives in the signed PDF.

## When facts change

A W-9 does not expire. A new name, entity, or address means a new form. Send the person a fresh copy from Contracts the same way you sent the first. The signed one stays on file.
