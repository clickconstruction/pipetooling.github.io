---
title: invite someone to sign in
category: Getting Started
roles: dev
keywords: invite, invite as user, preview the invite, what the invite email says, subject line, change the address, restore and invite, invite via email, new user, new hire, add user, manually add user, set a password, make a link, send no email, copy the link, create login, role, choose a role, training mode, read only, accounts, attach a login, attach with a password, no email, no login, remove a login, take a login away
order: 41
---
You invite a new hire by email and they choose their own password. Or you set a password now and hand it over. Or you make the link and send no email.

Both start at People → Users → {{button:blue|+ Hire}}. See *hire someone*. One form makes the login, the roster row, pay and the workday in one go.

## Email them a link

1. Open People → Users and press {{button:blue|+ Hire}}.
2. Type their **name**, pick their **kind** and type their **email**.
3. Leave **Send the invite** ticked. Under *How they sign in*, keep **Email them a link**.
4. Tick ***Start in training mode (read-only)*** if they should look around before they can change anything.
5. Press **Hire** at the foot of the form. The button shows their name.

The email says who they are joining as in plain words: *"You've been invited to join … as a Helper"*. Its link opens a **Welcome** page where they set a password once.

:::example Which role?
**Helper** or **Subcontractor** for field crew. They see their own day and their own pay, nothing else. **Estimator**, **Assistant**, **Controller**, **Primary** and **Superintendent** are the office and supervising roles. **Leader** sees every office route. **Dev** is administration. If you are unsure, start low. A dev can raise a role later from the person's desk.
:::

## Set a password now

Use this when someone will not click an email link. On the same form, pick **Set a password now** under *How they sign in*. Type the password in **Password** and again in **Type it again**. No email goes out. You give them the password in person or by phone.

## Make a link, send no email

Use this when the email would not reach them, or when you want to hand the link over yourself.

1. On the same form, pick **Make a link, send no email** under *How they sign in*.
2. Press **Hire** at the foot of the form.
3. The form shows **The invite link**. Press {{button:gray|Copy the link}}.
4. Give the link to the person. They choose a password from it.

No email goes out. The login is made at once, so **View as…** lists the person straight away. The link shows in this form alone. Copy it before you close the form.

## Training mode from the first minute

Ticking ***Start in training mode (read-only)*** flags the account before they ever sign in. They see everything their role can see. Every save is blocked. Clocking in and out still works, so their hours reach payroll. Switch it off from their row on People → Users → Account when they are ready. The person's desk has the same switch on its *Training mode* row. See *put someone in read-only training mode*.

## Attach a login to someone already on the roster

A person added without an email has no login. The person's row on People → Users says {{chip:gray|no login}}. The person still holds hours, pay, paperwork and a portal.

1. Open their desk. The ⋯ menu on their row has **Attach a login**, or scroll to *Access & account*.
2. On the **Login** row press {{button:blue|Attach a login…}}.
3. Type their email and press {{button:blue|Attach and send the sign-in email}}.

The login lands on the same person. The person's hours, Charged as and pay stay where they are. The email carries a link that signs them in, and they choose a password from it.

### Attach with a password and no email

Use this when the person will not open an email. The same form asks *How they sign in*.

1. Pick **Set a password now**.
2. Type the password in **Password** and again in **Type it again**.
3. Press {{button:blue|Attach with this password}}.

No email goes out. You give them the password in person or by phone. They sign in with their email and that password.

Only a dev can attach a login. An invite to that address from the Hire form is refused, and the refusal points you here. Nobody is made twice.

## Invite someone on the roster who has no account

Some people on the roster were never given an account. Their sheet shows a **No login** band with {{button:amber|Invite as user}}.

1. Open their sheet. Or find their row on People → Users and press **⋯**.
2. Press **Invite as user**. A window opens and nothing is sent yet.
3. Read the email. The window shows **From**, **To** and **Subject**, then the words they will get.
4. To use a different address, press the address on the **To** line. Type the new one and press **Keep**.
5. Press {{button:blue|Send the invite}}.

The link in the email is made when the invite is sent. The window shows a placeholder where the link will be.

### What the button says

The button names everything the press will do.

- **Send the invite** sends the email and nothing else.
- **Save the address and send the invite** saves the new address on their roster row first.
- **Restore and send the invite** is for an archived person. It puts them back on the roster first.

While it works, the button says which step is running. When the invite has gone, the window closes. A note says where the invite went.

### If the invite does not go

The window stays open and the reason shows in red. A step that already finished stays finished. Fix what the reason names, then press the button again.

### If their employment ended

The window sends nothing for an archived person whose employment has an end date. Press {{button:amber|Bring back…}} in the window. See [bring back a teammate](/help/bring-back-a-teammate). Send the invite after that.

### If they are already a person here

A person whose account is archived can still show a row on People → Users. That row has no **Invite as user**. An invite would make them a second person.

Open their desk and press **Restore** under *Access & account*. Then press {{button:blue|Attach a login…}}. See [Attach a login to someone already on the roster](#attach-a-login-to-someone-already-on-the-roster).

Only a dev sees the window. Everyone else sees **Ask a dev to invite**.

## Changing a role later

Open their desk. The **Role** menu on the *Access & account* section asks you to confirm before it saves. **Cancel** leaves the role exactly as it was.

## Take a login away

A dev can remove a person's login and keep the person. Open their desk and find the **Sign-in** row under *Access & account*. Press {{button:outline|Remove the login…}} and confirm.

The sign-in, any password and their push devices go. The person, their hours, Charged as, pay, paperwork and portal stay. The row then reads {{chip:gray|no login}}, and **Attach a login** brings a sign-in back on the same person.

Nobody can remove their own login. A sample account or a digital twin keeps its login and retires from its own door.

## Good to know

- The invite link is for setting a password once. If they open it again while already signed in, the page says **You're already set up** and offers Sign in. It never resets a password.
- If a link expired, open their desk and press {{button:outline|Send sign-in email}}. It sends a fresh link that signs them in.
- People → Users → **Add to roster** with *Also attach a login* ticked is the other door. It makes the person, then attaches the login and sends the sign-in email. The role comes from the roster kind. It does not offer training mode.
- The invitation wording, including the company name at the top, is editable at Settings → **Templates** → *Invitation Email*.
