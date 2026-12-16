---
name: "A feature-complete contract editor: the words first, read as the signer reads them, blanks, what a save changes, who signed each version, templates, and a phone"
number: 459
group: waiting
status: asked 2026-11-30 (UTC), in run 14 · drawn as a canvas of seventeen artboards the same day · the person said the same day to build all of it · steps 1 to 4 and finding 667's mend merged 2026-11-30 (steps 3 and 4 as one PR, #10481; the mend as #10483) · step 5's first part, words kept on the computer for a paper's Edit form, built 2026-12-04 as v2.9314 · step 5's second part, the save held when the paper was saved again and the save with no signal, built the same day as v2.9318 · step 6, the template shelf, built the same day as v2.9319, in the library's own list and form · the packet that keeps its templates built 2026-12-07 as v2.9445 · the looks of v2.9314, v2.9318, v2.9319 and v2.9445 made on a ZZ Test paper on the live site 2026-12-07 by the walker of run 26, all a pass · a fault that walk met, Unassign deleting a form that was out for signature, mended the same day (finding 1000, v2.9459), its look a pass · steps 7 to 12 are not started
summary: >
  The Contract library is strong on the record: every version, what changed between two, which copy
  carries which words. It is weak on the writing. The words are a bare box at the foot of a long form.
  The box opens on HTML, where typed lines run together. Nothing shows what the signer will read, a
  change is seen only after the save, a blank is brackets typed by hand, and a closed window loses what
  was typed. This card draws a whole editor. The words come first and the paper's facts sit one press
  away. The signer's view stands beside the words at a desk, and behind one switch on a phone. Blanks
  go in from a short list. Before Save the page shows what the save changes and who signed the old
  words. The paper's own page says who signed each version. A paper can start from a template. Typed
  words are kept through a closed window, a lost signal and a second writer. The plan is twelve small
  steps, and the first seven need no migration and no deploy.
next: Step 7, the editor as its own page, which is a lane of its own. One commit for it, a pure move of the Edit form, is pushed on the branch `papers/459-editor-page` with no PR. Step 5 leaves the Add form's words, which are not kept on the computer yet. Step 6 leaves the pick lists outside the library, which still list a template. The looks of v2.9314, v2.9318, v2.9319 and v2.9445 passed on 2026-12-07. Finding 1033's look (v2.9519) passed on 2026-12-08. One call on Unassign waits on the person, under *Run 26's looks*.
size: L as a train of twelve (S · S · S to M · M · M · S to M · M · M to L · M · L · M · M); left: steps 7 to 12 (M · S · M · L · M · M)
blocker: None for steps 1 to 7. Step 8 waits on card #457's step 2, which keeps the blanks.
ver: v2.9056 · 9058 · 9061 · 9063 · 9065 · 9074 · 9080 · 9083 · 9314 · 9318 · 9319
opinion: build — steps 1 to 5 are small, client only, and each one mends a thing a person meets on every edit; the toolbar is the only large step and can wait
---

# A feature-complete contract editor (#459)

**The mock-up:** [`mockup.html`](./mockup.html) beside this card, a static copy of the design canvas at
https://claude.ai/artifact/MjdVL6U2hYg1DdFWaaiWkZ (private to the account that drew it until it is
shared from its Share menu). Seventeen artboards in eight rows: today, A, B, D at 1280 and 1024, the
save window, the paper's page, a new paper, the library, the three ways words are kept, four phone
screens, and three in the dark theme.

## Made-up names only, and no agreement wording here

Every name, company, phone number, date and count in this card and its mock-up is invented. A paper's
words in the mock-up are grey bars or plain filler that says it is filler. No agreement wording goes in
the repo, as cards #389, #439, #451, #456 and #457 already hold.

## The ask, in the person's words

2026-11-30, to the managing session of run 14:

> Show me a mock-up of what you think a feature complete editor would look like and how we could do it
> in a tasteful way where it's easy for a user on a desktop to work with. And possible on a phone for a
> user to work with.

And the same day, in the design thread, after the canvas was up: "I think your mock-ups are just absolutely wonderful. Can you please help me build all of it? Always asking yourself is this the best we can do along the way? and letting me know when it is totally live and tested?" So D is built whole, each call below as D draws it, and each can still be changed.

The first ask followed two questions a few minutes earlier: "Do you feel like the contract editor is feature
complete and it is easy for a user to make changes to a document and see those changes?" and "do you
think that for every version we should see who has signed those previous versions?" The person also
asked for document templates: a way to start a paper from a template and build from templates quickly.

## What exists, read from `origin/main` at `58af504d05`

**The form.** `src/components/contracts/ContractBookModal.tsx` (1,664 lines) holds **Add Contract** and
**Edit** as one long form: Packet, Document name, a canonical URL, Tags (comma-separated), Audience, a
secrecy tick, a version date, and last **Library body (optional)**. The body is a bare text box of
eight rows with three format presses, HTML, Plain text and Markdown. A new paper starts on HTML.

**What each format holds** (`src/lib/contractBodyFormat.ts`, `renderContractBodyToSafeHtml.ts`,
`sanitizeContractSigningHtml.ts`):

| Format | What is kept at a save | What the signing page draws | What it cannot hold |
|---|---|---|---|
| HTML | The typed source, cleaned to a short list of tags: paragraphs, line breaks, bold, italic, underline, lists, four heading sizes, quotes, links, tables. Every attribute but a link's goes. | The cleaned HTML. Lines typed with no tags run together. | Anything outside the list. No size, colour or class. |
| Plain text | The words exactly as typed, trimmed. | The words with their line breaks kept. A run between two pairs of asterisks prints at 10 pt, the one mark a plain paper has. | Headings, bold, lists, links. |
| Markdown | The source as typed, trimmed. | Markdown turned to HTML, then cleaned by the same list. | What the list drops. |

**The PDF reads every format as plain paragraphs.** `contractBodyToPlainText`
(`supabase/functions/_shared/jobContractPdf.ts`) takes the tags and the Markdown marks off, and
`paperParagraphs` (`_shared/personPaperPdf.ts`) splits what is left by line. So a heading or a bold word
shows on the signing page and prints as an ordinary line on the signed PDF, and a numbered list prints
as dots. The two views of one paper differ today.

**What a save keeps.** `update_contract_book_entry` writes the entry, and `contract_text_versions`
gets one row per save of a paper's words, name, format or version date (v2.8968). The form's save
sends no reading of when the paper was last saved, so a second person's save lands over the first with
no word said. Both wordings stay in the history.

**What a typed word survives.** Nothing but the open form. The words live in the form's own state:
nothing is kept on the computer, and Escape or **Close** shuts the window with no question when no
save is running.

**What a signed copy keeps.** Its own words and their format (`signing_body_html`,
`signing_body_format`), the version it carries (`applied_text_version_id`, v2.8981), who signed and
when. A copy never follows a later edit.

**What the paper's page already knows about who signed.** `src/lib/contracts/paperHistory.ts` ties
every copy to a version, by its pointer or by its words, and counts the copies each version carries.
Each copy line already holds who it went to, who signs, its state and its signed day. The page prints
*N copies sent carry it* under a version and lists the names only under **Every copy sent**. So *who
signed each version* is a grouping of rows the page has already read.

**See what changed** (`wordingChange.ts`, `ContractPaperHistory.tsx`) compares two wordings a paragraph
at a time, then a word at a time inside a paragraph that changed. Words taken out are struck through on
the red tint, words added are underlined on the green one, and each paragraph starts with **Added**,
**Taken out** or **Changed**. It runs between two saved versions only.

**TipTap is in `package.json` and imported nowhere.** `@tiptap/react`, `@tiptap/starter-kit`,
`@tiptap/extension-link` and `@tiptap/pm` are listed, and no file under `src`, `supabase` or `scripts`
imports them. Its output is HTML made of paragraphs, headings, bold, italic, lists, quotes and links,
all on the cleaner's list once code blocks, strike-through and rules are switched off. So a paper
written in it stores as the HTML format that exists, with no migration.

**Templates.** There are none. **Make a copy** and **Make a copy from this version**
(`libraryCopy.ts`) are the nearest thing, and a copy says *Copy of …* through a reserved tag
(`copyOfTag.ts`). The secrecy tick and the kept-paper marks are reserved tags too.

**Blanks.** There are none. Card #457 says its papers hold each blank as plain words in brackets.

## The design

Lettered where two shapes truly differ. Everything after the letters is the same under each.

### A · plain words and a live view

No toolbar. The box holds plain words, and the signer's view stands beside it. It matches the PDF
exactly, since the PDF is plain paragraphs. It costs the least: steps 2 and 3 of the plan are all of
it. What it cannot do: a heading is a line in capitals, nothing is bold, and a blank in the box is its
key in braces, because a plain box cannot draw a chip. A row under the box, **Add a blank**, puts one
in with a press, so nobody types it.

### B · a small toolbar

The page itself is the editor: **Heading**, **Bold**, **1. Clause**, **Link**, **Blank**, **Undo**,
**Redo**, and nothing else. A heading is a heading and a blank is a mark in the words. One switch
turns the page to **Read as the signer**. It needs the editor library switched on, and the PDF taught
to draw a heading, or the two views drift further apart.

### D · the refined cut, the pick

B's page, with what the critique changed, reached through A's steps so each step ships alone.

- **The words first.** **Add a paper** or **Edit** opens the paper as its own page with the cursor in
  the words. One press from the library to typing.
- **The paper's facts one press away.** The name is changed in place at the top. Packet and who it is
  for show as chips. **The paper's facts** opens a small panel of values changed in place: name,
  packet, who it is for, tags as chips, the version date, a link to its file, the secrecy tick and the
  template tick. On a phone it is a sheet.
- **No format to learn.** The three format presses go. A paper written here is kept as HTML, the
  format that exists. A plain paper becomes HTML at its first save here, and its history says only the
  layout changed where no word did.
- **As the signer reads it.** At a desk the signer's view stands beside the words, always on the light
  ground the signing page uses. **Write**, **Both**, **Read** picks the layout, and a small laptop
  keeps **Both**. A second switch, **Signing page** or **PDF**, stands only until the PDF draws what
  the page draws (step 11).
- **In this paper.** A rail lists the paper's headings and says which hold words not saved yet. It is
  how twelve pages stay usable: a press jumps both columns. At 1024 it is a menu in the toolbar, and
  on a phone it is **Outline**.
- **Blanks.** As card #457's step 2 keeps them: a key in braces from one fixed list of eight the app
  knows, and braces around any other word stay plain words. Nobody types a key. **Blank** opens the
  list by plain name: the code name, the site's address, the site contact's name and phone, the
  signer's name and title, the company's name, the day the base was signed. Each row says where its
  value comes from. **What the writer sees:** a chip, the blank's plain name in a dashed pill, at a
  desk and on a phone alike. The key shows only in today's plain box, tinted, until the toolbar step.
  **What a reader sees:** the value in a solid pill on the blue tint, in the office's **Read** view
  and at a send. With nothing to fill it: an amber dashed pill with a warning sign, its name and
  *not set*. The send is held, the blank is named above the press, and its door opens.
  The signer's page and the PDF print the value
  as plain words. The fill happens when the paper is read, never onto a copy's words, so a copy
  still matches its version, and the values are frozen at the signature.
- **Before the save.** The foot of the page says what the save changes: *This save changes 1
  paragraph. 6 people signed the words before it.* **See what this save changes** shows the page's
  own marks, with **Next change** to step through a long paper. Under them: how many signed the old
  words, their names and days one press away, and the pick the owner settled on 2026-11-30 (card
  #456, call 14): **Only new signers** or **Everyone signs again**. The save press says what it will
  do: **Save as Version 4**, or **Save as Version 4 and ask 5 to sign again**, with anyone held named
  with the reason.
- **Who signed each version.** On the paper's own page each version says how many copies carry it,
  how many signed and how many wait, and **Who signed** opens the names and days with each signed
  PDF. When the wording is newer than what people signed, the top of the page says so: *2 signed
  Version 4, the words that stand today. 6 signed an earlier version.*, with **See the 6** and **Ask
  the 6 to sign Version 4…**.
- **Templates.** A paper is a template when **Keep it on the template shelf** is ticked in its facts.
  A template is never sent: its row offers **Start a paper from this** where a paper offers **Send
  to…**, and carries a **Template** chip and how many papers it started. The library lists
  **Templates** above **Papers in use**, with a filter for each. A new paper opens ready to type with
  one row above the empty page, **Start from**: a blank page, the shelf, or a copy of any paper. The
  row goes away at the first typed word. A paper started from a template says so, as a copy does.
  The shelf holds what the office ticks. The repo ships none, since no agreement wording lives here.
- **Typed words are never lost.** The words are kept on the computer every few seconds, for that
  paper and that person. A closed window or the app's own reload never asks and never loses: the
  library's row says *Unsaved words on this computer*, and opening the paper brings them back with
  **Carry on writing**, **See how they differ**, **Put my words aside**. (Built in v2.9314 for the
  Edit form. Since 2026-12-01 the window asks before it closes, Taunya's call on findings 755 to 793,
  so the ask stays, **Close without saving** drops the kept words, and the kept words serve the roads
  that never reach the ask: a closed tab, a reload, a sign-in that ran out. A secrecy paper's words
  are never kept. Each is a pick made while Taunya was away, with its undo in the fragment.) A save with no signal says
  so, keeps the words, and offers **Try again**. A second person in the paper shows as one quiet
  line. Whoever saves second is held and shown both sets of changes: **Save mine onto theirs**, **See
  both**, or **Keep mine as a copy**. A paragraph both changed is shown both ways, and the one not
  picked stays in the version before.
- **A phone.** The same editor in one column. **Write** or **Read**, never both. The toolbar is six
  presses above the keyboard, every press 44 px, nothing scrolls sideways. The facts are a sheet and
  the save window is a full screen with its press at the foot.

### The critique, and what it changed

- **Presses to typing.** A first drawing put a window of three doors before the editor. It was a
  window of picks in the way. Now **Add a paper** lands in the words, and **Start from** is a row on
  the empty page. One press for a blank page, two for a template.
- **Formats.** A first-timer should not learn that formats exist. D names none. What is left to tell
  them is the **PDF** switch, and step 11 removes it.
- **Red and green.** To a colour-blind reader the two tints read alike, in either theme. The marks do
  not lean on them: taken out is struck through, added is underlined with a thick line, and each
  paragraph opens with its word. An underline also means a link and a value that can be changed, so
  the added mark is the thick one and a link is not drawn as a link inside the marks. **Next change**
  is there so nobody hunts by colour. Measured from the tokens: the red and the green words clear
  4.5 to 1 on their tints in both themes. The lowest is the light theme's green, at 4.8.
- **Twelve pages.** Two columns of twelve pages is a long scroll. The rail, the two columns moving
  together, **Write** or **Read** alone, and the folded *N paragraphs the same* are the answer. Words
  pasted from a word processor keep headings, bold and lists and lose everything else, tracked
  changes among them.
- **What a phone cannot do.** It cannot show the words and the signer's view at once. A paragraph
  both people changed stacks, where a desk shows it side by side. A long paste and a twelve-page
  draft are slow on glass. The toolbar must ride above the keyboard, which is the fiddly part of the
  build. The phone is for changing a word or a blank on site, and the card says so.
- **The blank, tested.** An underline already means a link, a value that can be changed and an added word. So a filled blank is a pill and never an underline. On a site's panel, where its value can be changed, it is the app's own changeable value. Eight presses under the box is two rows at a desk and too much of a phone's screen, so on a phone **Blank** is one press that opens the list. A first drawing filled the blanks when a copy was made. That would leave the copy matching no version, so the fill moved to the read.
- **Preview.** Today **Preview** opens a new browser tab, and the library says nothing when the browser holds the tab back (a walk of 2026-11-30). In D the signer's view is in the page, and **Preview** on a paper's row opens that page on **Read**. No new tab is needed to read a paper.
- **A save that sends.** One press that saves and emails six people is heavy. The press carries its
  count, and the same ask also stands on the paper's page after a plain save. Which door comes first
  is a call below.
- **Not drawn.** A form's boxes, and the clause papers of the Scope tab in two languages. This editor
  is for a paper of words. A plain paper with a 10 pt statutory sentence stays plain until step 11
  gives HTML the same run.

## The plan

Smallest first. Each step is one PR and ships alone. Steps 1 to 7 need no migration and no deploy.

| # | Step | Size | Owes on prod |
|---|---|---|---|
| 1 | **Merged, v2.9056 (#10472).** **Who signed each version.** Per version: signed and waiting, **Who signed** with names, days and each PDF. The top note when the wording is newer than what people signed. `paperHistory.ts`, `ContractPaperHistory.tsx`, the guide. | S | Nothing. |
| 2 | **Merged, v2.9058 (#10475).** **The words first, and a new paper opens on plain text.** The body moves above the facts, the facts fold under **The paper's facts**, the format presses move into that fold. A paper already kept as HTML or Markdown keeps its format. | S | Nothing. |
| 3 | **Merged, in #10481 with step 4 (v2.9063, v2.9061).** **Read beside the words.** *As the signer reads it* next to the box, drawn by the function the signing page uses. **Write** or **Read** at a narrow width. | S to M | Nothing. |
| 4 | **Merged, #10481, without Next change.** **What this save changes, before Save.** `wordingChange` between the saved words and the box, **Next change**, who signed the old words, **Save as Version N**. | M | Nothing. |
| 5 | **Built, v2.9314 and v2.9318, for a paper's Edit form.** **Typed words are never lost.** Words kept on the computer and brought back, the lost-signal panel, and a save held when the paper changed since it was opened, read just before the write. Left: the Add form's words, and the looks. | M | Nothing. A later S step puts the same check inside the save function, with one migration. |
| 6 | **Built, v2.9319, in the library's own list and form.** **Templates.** The tick, a reserved tag beside the copy tag, the shelf, **Start a paper from this**, the **Start from** row. **A packet keeps its templates, v2.9445:** assigning a packet, and ticking a template into a packet people have, makes no copy of it. Left: the pick lists outside the library still list one. | S to M | Nothing. A refusal inside the server's own send roads would be a migration. |
| 7 | **The editor as its own page.** D's page without the toolbar: the name in place, the facts panel, **In this paper**, the foot. A cut of `ContractBookModal.tsx`. | M | Nothing. |
| 8 | **Blanks.** Card #457's step 2 builds the keys, **Add a blank**, the fill when a paper is read and the held send (its PRs 2a to 2e). This card's part is the look: the chip in the words once the toolbar stands, and the underlined value in **Read**. | S here, on top of M to L there | On card #457: one migration and three deploys. Nothing more here. |
| 9 | **Everyone signs again.** From the save window and from the paper's page, as a batch that does what is ready and names what it held. It uses the send function as it is. | M | Nothing new. It sends real email, so its walk is on ZZ Test rows. |
| 10 | **The small toolbar.** The editor library, loaded only when a paper opens. Six presses. Kept as HTML inside the cleaner's list. | L | Nothing. |
| 11 | **The PDF draws headings, bold and numbered clauses.** `_shared/personPaperPdf.ts` and what reads it. The **PDF** switch goes. | M | A deploy of each function that draws a paper's PDF. |
| 12 | **The phone.** One column, the toolbar above the keyboard, the sheet, the full-screen save. | M | Nothing. A walk in the simulator. |

## The calls

Each is the person's, with a pick. On 2026-11-30 the person said to build all of it, so each is built as its pick reads until they say otherwise.

1. **Which editor: A, B or D?** Pick: **D**, reached through A's steps. Steps 1 to 5 are the same under all three.
2. **A toolbar at all?** Pick: yes, the six presses of step 10, after the plain steps. It is the only way a heading is a heading and a blank is a mark in the words.
3. **Where is *Everyone signs again* asked?** Pick: both doors, the paper's page first. The save window opens on **Only new signers**.
4. **May a template be sent as it is?** Pick: no. A paper is started from it.
5. **What stands on the shelf at first?** Pick: nothing of ours. The office ticks its own papers.
6. **Two people in one paper: hold the second save and show both, or lock the paper to one writer?** Pick: hold and show. A lock is stranded by a tab left open.
7. **How long are unsaved words kept on a computer?** Pick: until saved or put aside, and thirty days after being put aside.
8. **Should the signed PDF draw headings and bold as the signing page does?** Pick: yes, step 11.
9. **The phone: the whole editor, or a short list of fixes?** Pick: the whole editor, drawn for small fixes.

## How it sits beside the other cards

- **#457, secrecy as three fixed papers.** Its step 2, *a plain paper fills blanks*, is where a blank is built: the fixed list of keys, **Add a blank**, the fill at the read, the held send. Both canvases draw one blank, agreed between the two design threads on 2026-11-30: a solid pill on the blue tint where it is filled, and an amber dashed pill with *not set* when nothing fills it. This card adds only the chip a writer sees in D's page.
- **#456, the Sub NDA builder.** Its step 6, words changed for one job, takes the same pick this card draws at the save: everyone again, or only new signers.
- **Add a blank is in both forms since v2.9080.** The press stands under the words box, offers the six blanks that fill, and **As the signer reads it** draws each as a pill. A paper that holds a blank can be sent since v2.9068, and a blank with no value holds the send by name.
- **#458, sign off a QR code.** No overlap. A paper started here is sent by any road.

## How to verify, on ZZ Test rows

- **Step 1:** on a ZZ Test paper with two saved versions and a signed copy of the first, the paper's page says how many signed each version, **Who signed** names them, and the top note counts the earlier signers.
- **Steps 2 and 3:** **Add Contract** opens with the words above the facts on plain text. Two typed lines read as two lines in the signer's view.
- **Step 4:** change one word of a ZZ Test paper. Before the save, the window marks that word and counts who signed the old words.
- **Step 5:** type, press Escape, and the app asks **Close without saving?** with what the body was and is now. **Keep editing** stays with the typed words. **Close without saving** drops them, and the paper opens again with its saved words. With the signal stubbed off, **Save** keeps the words and says why. Save the same paper in a second tab, then in the first: the first is held and shown both.
- **Step 6:** tick the template tick on a ZZ Test paper. Its row loses **Send to…**, and **Start from** offers it.

## Where it stands

Read, drawn, critiqued and written up on 2026-11-30 (UTC), and the person said the same day to build all
of it. Steps 1 and 2 are on main. Steps 3 and 4 are on main as one PR (#10481), and so is the mend for finding 667,
**Preview** saying so when the browser holds its tab back (#10483). Each step's state is in its row of
*The plan*. Nothing owes a push or a deploy. Step 5's first part is built (v2.9314, 2026-12-04): a paper's
Edit form keeps its unsaved words on the computer and the next **Edit** opens on them. Its second part is
built too (v2.9318, the same day): **Save** reads the paper first and holds when it was saved again, and a
save with no signal keeps the form and offers **Retry**. Step 6 is built in the library's own list and form (v2.9319, the same day): the tick, the two halves, **Start a paper from this** and the **Start from** pick. A packet keeps its templates since v2.9445 (2026-12-07): assigning it makes no copy of one. The pick lists outside the library still list a template, and the fragment lists the rest. Steps 7 to 12 are not started: the editor as its own page, the look of blanks, everyone signs again, the
toolbar, the PDF drawing headings, and the phone.

Findings on these files from the walks of 2026-11-30: 651 and 655 (where the cursor stands when the library
opens and after **Cancel**) and 656 (the delete confirm's cursor) are mended in v2.9074. One half of 655 is
not: **Cancel** on **Send again** is the send window's, not this form's. 703 and 704 (on a phone, **Add
Contract** opening under its **Packet** menu, and the box for the words a screen tall) are mended in v2.9083.

## Run 24's questions, answered

The owner answered on 2026-12-07: build the picks.

1. **Step 5's Escape road.** The app is right as it stands, and the step above now says what it does.
2. **Close without saving shuts the whole Contract library window.** Left as it is.

## Run 26's looks (2026-12-07)

Made by the browser walker of run 26 on the live site, on a ZZ Test paper and a ZZ Test person of its own.

- **v2.9314, v2.9318 and v2.9319: all a pass.** Words kept on the computer for a paper's Edit form, the save held when the paper was saved again, and the template shelf.
- **v2.9445, the packet that keeps its templates: a pass.** No copy of the template landed on the person's list, and the Assign packets window said *1 template stays in the library.*
- **Finding 1000, mended in v2.9459, its look a pass.** **Unassign** on a packet deleted a person's form that was out for signature, and asked nothing. It now keeps every paper that is out and says so.
- **Finding 1033, mended in v2.9519.** After v2.9508 the **Unassign** window named the paper of words alone while a form's empty copy went beside it: one paper named, two cleared. The window now names every paper that goes, and the press and the toast count them all. Its look passed on 2026-12-08.
- **Asked of the person, not answered yet.** Should Unassign also clear a never-sent paper of words, behind a confirm that names what goes and what stays? The mend's pick is yes, on the person's word, since it deletes more than today.
