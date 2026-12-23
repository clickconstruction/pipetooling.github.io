---
title: send one contract to one person
category: Office
roles: dev, master_technician, assistant, controller
keywords: contracts, send for signature, show a code to scan, qr code, sign on their phone, quick send, agreements panel, add document, contract book, one document, email, what the sub sees
order: 75
---
You do not need to assign a whole packet just to get one document signed. There are two fast paths, both in People → Contracts.

You can also start on Documents. See [Send a paper to sign](/help/find-an-agreement-we-sent-or-signed#send-a-paper-to-sign).

## Send from the Agreements panel

Best when you are thinking document-first. For example, "who still needs the Handbook?"

1. On desktop, the **Agreements** panel lists the documents someone holds, beside the people list. Each card has a {{button:blue|Send to…}} button. The documents nobody holds yet sit behind one press, such as {{button:outline|Show 9 unassigned documents}}. Press it and their cards open under the others, each with its own {{button:blue|Send to…}}.
2. Click it and pick the person. The list is split for you:
   - **Hasn't received it yet** lists people with no copy, or an unsent one waiting to go.
   - ***Already has it (resend)*** lists people with a {{chip:yellow|sent}} copy. Picking them resends a fresh link.
3. The normal **Send for signature** email opens with the person's roster email already filled in. {{button:blue|Send email}} and you are done.

:::example Where the contract text comes from
The signing page uses the newest **Contract Book** copy of the document. If the document only exists as personal copies (no library entry), the most recent copy with contract text is used instead.
:::

People who have already **signed** the document are not listed. The card's expanded view shows them.

## Send from a person's row

Best when you are thinking person-first. For example, "get Russell set up."

1. Expand the person and click {{button:outline|+ Add document}}.
2. Pick **From Contract Book**, the common case. Choose the document. Its name, contract text and applied version fill in automatically.
3. {{button:blue|Send now}} opens the send email immediately. Or {{button:outline|Save for later}} files it as {{chip:red|unsent}} to send from the row later.

Need something unusual? **Customize text or applied date** under the document list opens the full editors. The **Custom or already-signed** path is the complete form. It covers blank documents, uploads of already-signed copies, everything as before.

## Say who signs

The **Send for signature** window has two boxes above the email address.

- **Signer name** opens on the person the paper is filed under. Change it when someone else signs for them.
- ***Title (optional)*** is the signer's title, such as Owner. Leave it empty when it does not matter.

The paper keeps the name, the title and the address it went to. Sending again opens on the same name and title.

## Show a code for someone standing with you

Use this when the person is in front of you. They sign on their own phone, and no email is sent.

1. Open the **Send for signature** window, as above.
2. Check **Signer name**. Type a title if it matters.
3. Press {{button:outline|Show a code to scan}}. The **Signing link** window opens with a code.
4. Turn your screen to the person. Ask them to point their phone's camera at the code.
5. Watch the line under the code. The line reads *Waiting*, then *Opened*, then *Signed by* with their name.
6. Press **Close** when they have signed.

The paper is made when you press **Show a code to scan**. Its line is then on Documents → Signatures → Agreements, like any paper you send.

Someone already on file needs no email address for a code. Someone on no list needs their email typed first. Their record starts from the address.

**Show a code to scan** and **Send email** stay at the foot of the window while you scroll.

You get a push and an email when they sign.

If you close the window before they sign, find the paper's line on Agreements. Press **Show the code again** there. The same code opens and no new link is made.

The press is not there for a paper that is already out. Find that paper's line on Agreements and press **Show the signing link**. See [Let someone scan a code and sign](/help/find-an-agreement-we-sent-or-signed#let-someone-scan-a-code-and-sign).

For several people at once, show one code from the job. See [Show the code](/help/let-everyone-at-the-table-sign-off-one-code#show-the-code).

## Read the paper before you send

The window shows the email the signer will get. It can show the paper too.

Press {{button:outline|Read the paper}} in the **Send for signature** window. The paper's words open under the button, as they will go. **Close the paper** puts them away.

Nothing is sent and nothing is saved when you read it. A form has no such button, and neither has a paper that is a link alone.

## Change the words for one send

Sometimes one company needs a few words changed that no one else should get. You can change the words of the one copy you are about to send.

1. Start a send to one person. Use **Send to…** in the **Agreements** panel here, or **Send a paper** on **Documents → Signatures → Agreements**.
2. In the **Send for signature** window, press {{button:outline|Change the words for this send only}}.
3. A box opens on the library's words. Change them.
4. Press **Keep these words**. The window says the copy goes with words changed for this send.
5. Press **Send email**.

Only that copy changes. The paper in the Contract library stays as it is.

**Read the paper** then shows the changed words, so you can check them before you send.

**Put the library's words back** undoes the change before you send. The paper's **History** in the Contract library lists the copy as words changed for this send.

The press is not there for a form. It is not there for a copy that is already out.

## See what a form will ask

Some papers are forms the signer fills in. When you send one to an outside company from **Send a paper**, the window shows **What they will be asked**.

Each line is one question. It says **must** or **can skip**.

A line may start filled, from what we know of them. That comes from their record and from the name, the title and the email you typed above. The signer sees it filled and can change it.

An underlined value is yours to change. Press it, type, and press **Keep**. Empty it and the signer types it themselves.

A line with nothing on their record has {{button:outline|Fill it in}}. Press it to type the answer for them.

A number that is kept hidden is never filled in ahead. Neither is a signature or a tick box.

Nothing is saved until you press {{button:blue|Send email}}. A paper you send again keeps what it went with the first time.

A person on the roster gets the same list, for a form that asks about them or their company. It shows here in People → Contracts too.

Some lines then say the roster fills them. Those are their name, their phone and their email. The roster fills each one when they open the paper.

A sub who is kept with a trade company starts with that company's name and address. Anyone else starts those lines empty. Press {{button:outline|Fill it in}} on a line to type what you know.

## What the email looks like

The **Send for signature** dialog shows the real email before you send it. It is built by the same code that sends it.

:::example The email, top to bottom
The CLICK. letterhead on the same paper as the sub portal · **One document to sign** · the document name · "Sent to you by <you> · Click Plumbing and Electrical" · your opening message · three steps (open, read, type or draw a signature) · {{button:amber|Read and sign}} in safety orange · the link and the date it stops working · one line offering paper instead (reply or call the office) · a note that the signed copy stays on their portal page (or on file with us when they have no page) · one line in Spanish pointing at the portal's **Español** button · how to reach you.
:::

- It comes from **Click Plumbing and Electrical**, and replies go to **you**.
- The subject is ***Please sign: <document> · Click Plumbing and Electrical***. Type your own in the **Email subject** box to replace it.
- **Opening message** is the only part in your words. Leave it blank for the default line. Or write it like a text to the person: "Lorena, here's the agreement we talked about. Sign once and it covers every job."
- The link works for **14 days**. Sending again mints a fresh link and a fresh email.

The link opens the signer's page. The paper stands in a box above the signing form. The icon in the top right corner of the box is **Full screen**. It opens the paper over the whole window. **Back to signing** brings the signer back to the form. When the signer presses **Submit signature** with something missing, a message names every missing thing. The page then moves to the first one.

## When the email does not go

Sometimes the mail service refuses an address. The paper is still made, and its signing link works. The window does not close. An amber block above **Send email** says so.

- The first line names the address that was not written to.
- The next line is the mail service's own reason.
- **The signing link** sits in a box under it.

You have three ways on.

1. Fix the address in **Signer email** and press **Send email** again. The same paper goes to the new address.
2. Or press **Copy the signing link** and send the link yourself, by text or by your own email.
3. Or turn the screen to the person. The same link is drawn as a code under the box, and their phone's camera reads it.

Press **Close** when you are done. The paper's line is on the list.

On Documents → Signatures → Agreements that line reads *email did not go*, with the day the paper was made. It reads so until an email goes, or until the signer opens the link. Press **Send again** on the line to try the email again.

## What canceling does

**Cancel leaves nothing behind.** Picking a name in {{button:blue|Send to…}} only opens the email. The person's copy is created the moment you tap {{button:blue|Send email}}. Close the dialog instead and there is no unsent copy. There is nothing new under **Needs attention**, and nothing for anyone to clean up.

:::example The one exception
{{button:outline|+ Add document}} → {{button:outline|Save for later}} files the copy as {{chip:red|unsent}} on purpose — that path *is* the save. It counts toward **Needs attention** until you send or delete it (row ⋯ menu → Delete).
:::

## Delete a paper, and what is kept

Open a paper's row menu on **People → Contracts** and press **Delete**. A window asks first.

You can delete a paper that was never sent. You can delete a paper that waits for a signature. Its signing link then stops working.

A signed paper is kept. Its menu has no **Delete** and says so. It is the record that someone agreed.
