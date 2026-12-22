---
title: add a part and its prices fast
category: Office
roles: dev, master_technician, assistant, estimator
keywords: add part, new part, duplicate, already in the book, model number, same part twice, use that part, part type, supply house, prices, takeoffs, materials, parts book, keyboard, tab, save and add another, several parts, new line, sold in, sticks, coil, box, minimum order, 20 ft, low mark, running low, low on site, reorder
order: 82
---
The **Add Part** form is the same everywhere it appears. It is built for the keyboard, so you can add a run of parts without touching the mouse.

It opens from any part picker in Bids → Takeoffs, from the assembly modals, and from Materials → Parts Book. A takeoff is the list of parts a bid needs. A modal is a pop-up window.

## The fast flow

1. The **Name** field is focused as soon as the form opens. Just start typing.
2. **Tab** to Manufacturer, then to **Part Type**. Click it, or press {{chip:gray|Enter}} or {{chip:gray|↓}}. The box itself becomes a search field. Type a few letters to filter, then press Enter to pick.
3. Keep tabbing into **Prices**. Each price is one line: supply house, price, effective date. A supply house is the store you buy the part from. The supply house picker searches the same way as Part Type. The **effective date fills itself with today** the moment you pick a supply house or type a price. Change it or clear it if the price is from an older quote.
4. **A blank price row is always waiting at the bottom.** The moment you fill anything in the last row, a fresh one appears below it. Just keep tabbing and typing. Empty rows are ignored on save.
5. Press **Enter** anywhere, or click {{button:blue|Save}}, to save.

The **×** remove buttons are mouse-only. Tabbing skips them, so the keyboard path stays supply house → price → date → next row.

## When the part is already in the book

As you type the name, the form checks the parts book. If the part is on file, a yellow strip says so and shows the part.

- It knows a model number however it is typed. `Z8702-9B-PC` and `Z87029BPC` are one number.
- It also catches the same name spelled another way, such as `TEE` for `T`.
- It never warns for another size. A 3/4 valve is not the 1/2 valve.

Press {{button:blue|Use that part}} to take the part on file. In Takeoffs it lands in the picker you started from, just as a new part would. Nothing is made twice.

Press {{button:gray|Mine is different}} when your part really is another part. The strip goes away and you save as usual.

:::example the same supply kit, typed two ways
You type `ARLO AX8802XL LR PC SUPPLY KIT`. The strip reads *Already in the book, by its model number* and shows `AX8802XL-LR-PC ARLO SUPPLY KIT`. You press **Use that part**, and the kit on file drops into your takeoff row with its prices.
:::

A price you typed on the form is not saved when you use the part on file. Add it from that part's **Prices**.

## Entering several parts in a row

Use {{button:outline-blue|Save & add another}}. The part saves and a green line says where it went. The form clears with the cursor back in Name for the next part.

In Takeoffs each press puts the part on your takeoff. The first part fills the line you started from. The app then opens a new line under the same fixture. The next part you save fills that line. You never search for a part you just added.

Save the last part with {{button:blue|Save & add}}. It fills the last open line and closes the form. Press {{button:gray|Cancel}} when you have no more parts. One empty line stays under the fixture, ready for a search.

From an assembly window, each press adds the part to that assembly.

In Materials → Parts Book each press puts the part in the book. There the last button reads {{button:blue|Save}}.

:::example a takeoff session
You are costing a lavatory and five of its parts are not in the book. You type the first name on the lavatory's line and press **Add Part**. You enter four parts with **Save & add another** and the fifth with **Save & add**. All five now sit on five lines under the lavatory, each with the price you typed.
:::

## Sold in: sticks, coils, boxes

Pipe is sold in sticks, not by the foot. Some fittings only come in batches. **Sold in** on the form says how a part comes. You type the number and pick the unit. The units are `20` **ft sticks**, `100` **ft coils**, `5` **per pack** or `10` **per box**. With that rule, a takeoff that needs 105 ft knows it buys 120 ft. One that needs 13 nuts buys 15.

- Most parts get it from their **Part Type**. A dev sets {{chip:purple|20 ft sticks}} once on *Copper pipe* in Settings → Catalogs → Material Part Types. Every copper part follows it. On the form the inherited number shows grey.
- Type a number to make one part different, such as a 10 ft stick or a 100 ft coil. Blank with no type means sold by the each, and nothing rounds.
- A takeoff line remembers the rule the day its part was picked, the way it remembers the price. So changing a part's rule later never re-costs a bid you already sent.

:::example Six entries cover the catalog
Copper pipe · 20 ft sticks. PVC DWV · 20 ft sticks. PEX · 100 ft coils. Black iron · 21 ft sticks. Fittings and fixtures stay by the each.
:::

## Low on site at: the office's own mark

The app works out what is running low on a site by itself. It reads how fast the site used each part in the last two weeks. Nobody has to set a mark.

Some parts the pace gets wrong. One is used in a burst. Another must never run out. On such a part, type a count in **Low on site at**.

- A part with a mark is low on every site with that count or fewer on hand. The pace does not matter.
- Blank means no mark. The part is then low by its pace alone.
- A mark is a whole number, 1 or more. The line under the field says what your mark will do.
- The mark belongs to the part, so it is the same on every site.
- Every seat reads a part low by its mark. That includes a helper and a subcontractor, who do not read the parts book.

The **Running low** lists read the mark. A part at its mark reads *at the office’s mark of 10* on its row. [See what is on every job site](/help/see-what-is-on-every-job-site-and-what-walked-away) covers those lists.

## Notes

- **Part Type** is optional. Leave it as "No part type" if none fits.
- **Effective date** defaults to today once a row has a supply house or price, but it is yours. Pick another date, or clear it for "current price". The app will not refill a date you cleared.
- When a supply house has a website on file, an **Open website** link appears under its price row. Use it for quick price checks.
