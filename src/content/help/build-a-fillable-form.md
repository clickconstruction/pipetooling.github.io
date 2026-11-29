---
title: build a fillable form from a PDF
category: Office
roles: dev, controller
keywords: forms, form studio, W-9, fillable PDF, boxes, contract library, sensitive, publish, schema JSON
order: 77
---
Some paperwork is not text to read and sign. It is a page to fill in, like the IRS W-9, an insurance form or a license application.

The **Form Studio** lets you upload that PDF once. You place the entry boxes where the answers go. Then you publish it as a Contract Book document. From then on it rides every rail an agreement does. That means packets, {{button:blue|Send to…}}, the portal's {{button:blue|Sign now}} and the compliance pills. The signer fills the real page. Nothing they type goes anywhere but onto that form.

## Create a form

1. Open **People → Contracts → {{button:blue|Contract library}} → Forms**. This is for a dev or the controller.
2. Tap {{button:outline|+ New form from a PDF}}. Pick the PDF. Give it a name and the issuer's revision label, for example *Rev. March 2024*. Choose the **paperwork type**. A W-9 form makes its copies count under the {{chip:green|W-9}} pill on its own.
3. Leave **Import its fillable fields as boxes** ticked when the PDF has them. The IRS W-9 has 23. Tap {{button:blue|Create and open}}.

:::example No fillable fields?
Scanned or flattened PDFs have none. The studio still works: you place every box by hand and the answers are drawn at those positions.
:::

## Make a form from a paper's words

A paper in the Contract library is words. A secrecy agreement written by hand is one. It has no place for the other side to write who they are. You can turn its words into a form.

1. Open **People → Contracts → {{button:blue|Contract library}} → Forms**.
2. Tap {{button:outline|+ New form from a paper’s words}}.
3. Pick the **Paper**. The form starts with the paper's name.
4. Type **Our name on the paper**. The studio remembers it for next time.
5. Tick what the signer is asked about themselves. A signature and its date are always asked.
6. Tap {{button:blue|Make the form and open it}}.

The studio draws the words onto pages. It writes who the paper is between, with a line for their legal name and their address. The signer's block sits at the foot. Every line already has its field.

The form opens like any other. Move a field, add one or take one off. Then publish and send it.

The paper in the library is not changed. Change its words later and make the form again.

The signer can read the words as text on their phone. **Read the words** is above the page.

## Place a field

The page renders in the middle with the boxes over it. The kinds of field are on the left.

Pick who the field is for under **Placing for**. Choose **The signer** or **Us, after they sign**.

Press a kind on the left, such as **Signature** or **Mailing address**. The studio says the kind is ready. Then press the spot on the page where the answer goes. **Put it in the middle** places it without a spot. **Cancel** puts the kind down.

A box takes the colour of whose it is. Orange is the signer's. Blue is ours.

The kinds under **About the signer** ask for the signer's own details. They are **Legal name**, **Company**, **Their name**, **Title**, **Mailing address**, **Phone**, **Email** and **Number**. Each one comes with its label, its Español label and its help line already written. **Number** is for a licence or a registration number. It is kept hidden, like any sensitive answer.

**Signer’s block** places a signature, a name, a title and the date in one press.

## Describe the boxes

The inspector on the right describes the selected box.

- **Drag** to move. Drag a **corner** to resize. **Arrow keys** nudge 0.5 pt, Shift for 5. **Shift-click** selects several. **Delete** removes.
- **Label** is what the signer sees for that box. Use plain words, like *Your name as on your tax return*. It has an optional Español label and a help line.
- **What it is about**: says what a text box means, such as a mailing address or a title. Pick *Nothing more. Plain text.* for an ordinary box.
- **Whose it is**: the signer, or us after they sign.
- **Fill in ahead**: fills the box before the signer opens it, from what we know of them. **Send a paper** shows what will be filled in. Pick *Nothing. They type it.* to leave it for the signer. A number and initials are never filled in ahead.
- **Type**: text, digits, checkbox, signature, date or constant. Digits are masked, for example `###-##-####`. A date is today or typed. A constant is printed every time, like your company's name and address in the requester box.
- **Sensitive**: tick it for a Social Security number or EIN. An EIN is an employer tax number. The answer is masked after entry. Afterward it exists only inside the signed PDF, never on the person's row.
- **Group**: checkboxes that are "pick one of" share a group. **One-of set**: two boxes where the signer fills exactly one, such as SSN or EIN.
- **Merge → digits**: select the three SSN cells the PDF provides and merge them into one masked number. Each segment still fills its own PDF field.
- **Rarely needed**: boxes the phone view skips unless the signer opens them. Exempt codes and account numbers are examples.

Solid borders fill the PDF's own field by name. Dashed borders are drawn at their position. Both are flattened into the page when the signer submits. Flattened means the answers become part of the page.

## Preview, save, publish

- {{button:outline|Preview filled PDF}} fills the real PDF with each box's **sample value** and a typed sample signature. Tick *outline boxes in preview* to see red rectangles around every box while you calibrate.
- {{button:blue|Save}} keeps the draft. {{button:blue|Publish…}} picks the **packet** and the **document name**. It creates the Contract Book entry, with audience *sub* by default. Republish after edits. The entry keeps its place.

## Working with an agent

Hand an agent the PDF and say "help me draft this". It can run `npm run forms:inspect`. It can draft the schema with `forms:draft`. The schema is the list of boxes as JSON. It can write the labels. It can render the filled page with `forms:preview --png` and send you the image. When it looks right, paste the JSON into **Import JSON** in the studio. Nudge anything that needs it, and publish.

## Forms with an office half

Some forms are signed by one person and completed by another. The I-9 is one. In the inspector, set **Whose it is** to *Us, after they sign, from the record* on the boxes the office completes. A kind placed while **Us, after they sign** is picked starts that way. The signer never sees them. After the signer signs, the record offers **Complete the office section**. That fills those boxes on the filed PDF and finishes it. **Preview filled PDF** shows both halves with sample answers.

## Delete a form

Each form's row has {{button:outline|Delete}}. The press removes the uploaded PDF and its boxes. A Contract Book entry built from the form stays and stops being a form. Signed copies keep their PDFs.

A form a job requires, or once required, cannot be deleted. The job's record keeps it. The form's {{button:outline|Delete}} is grey, and the row says how many jobs hold it. Take the form off every job and the record still holds it, so the form stays.

## A PDF that will not load

Some official PDFs are saved in a way the studio cannot read. The Texas DWC-83 is one. The studio tells you when that happens. Re-save the file. **Print to PDF** from any viewer works. Upload that copy instead. Re-saving usually drops the PDF's own fillable fields, so you place every box by hand.

## Forms we write ourselves

Some forms are ours, not a government's. The direct deposit authorization and the Texas lien waivers are examples. A dev builds those from source with `npm run forms:author`. That writes the PDF and its boxes together under `docs/forms/authored/`. Upload the PDF in the studio with **Import the PDF's fillable fields** off. Then **Import JSON** with the matching schema file. Publish as usual. To change the wording or the company address, change the source and re-run. Never edit the PDF by hand.
