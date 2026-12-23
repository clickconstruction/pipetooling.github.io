---
title: create an assembly while doing a takeoff
category: Office
roles: dev, master_technician, assistant, estimator
keywords: assembly, add assembly, save as assembly, takeoff, bundle price, use for takeoff, keep the part lines, nested assembly, items, parts search
order: 83
---
When a fixture needs an assembly that does not exist yet, you can create one without leaving Bids → Takeoffs. An assembly is a saved bundle of parts.

There are two ways in:

- **Save as Assembly** sits under any fixture that already has part lines. The new assembly starts pre-loaded with those parts. Its name is filled in as the count name, a dash, and the project name. An example is **I-6 - MCK LGLBPH**. Edit it before saving if you want something else.
- **Add assembly** is in a fixture's assembly picker when nothing matches your search.

Both open the same **Add Assembly** form. It also maintains the shared catalog, so anything you create here appears in Materials → Assembly Book too.

{{gif:create-an-assembly-while-doing-a-takeoff.gif|Save as Assembly: the form opens pre-loaded with the fixture's parts. One search adds more. Save creates it in the shared book}}

## Build the item list with one search

There is a single search box for items. It looks through **parts and assemblies at the same time**, with results grouped under those two headers. Parts show their manufacturer and part type. Assemblies can be nested inside your new one.

**Picking a result adds it immediately** with a quantity of 1. There is no type dropdown and no separate add button. The search clears and stays focused, so you can type the next item right away. Picking the same part again bumps its quantity instead of duplicating the row.

Each added item is one line. It has a {{chip:blue|P}} or {{chip:gray|A}} chip, the name and an editable quantity. Parts also have a **Prices** link. An **×** removes the line. The **×** is mouse-only. Tabbing skips it.

:::example nothing matches
Type a part name that isn't in the catalog and the last row of the results offers **+ Add "your search" as a new part…** — it opens the Add Part form with the name pre-filled, and the saved part drops straight into your item list.
:::

## Bundle prices

You can record what a supply house quotes for the **whole assembly**. That is optional. It is one quote per house, entered with a searchable supply-house picker. Pressing **Enter** in the price field adds the row.

When you arrived via **Save as Assembly**, each bundle price also has a **Use for takeoff** radio. Saving with one picked replaces that fixture's part lines with a single bundle line at that price.

- **One price** starts picked. You do not press anything.
- **Two or more prices** start with none picked. Pick the one this fixture should use.
- **Keep the part lines** is the last choice. Pick it to save the assembly and its prices and leave the fixture as it is.

The line under the choices says what saving will do to the fixture. The button says it too. It reads **Save and use $2,544.60** when a price is picked, and **Save assembly** when the part lines stay.

Individual part lines work the same way. A line normally prices at the **lowest** supply house. The **Catalog prices** link under the price opens the part's price list. There every supply house row has a {{button:blue|Use}} button. Pick the house you are actually buying from, even when it is not the cheapest. The line switches to that price, marked **Bid override**. **Reset to catalog** snaps it back to the lowest.

## Finish

{{button:blue|Save assembly}} creates the assembly and its bundle prices in the shared catalog. If you came from a fixture's assembly picker, the new assembly is applied to that fixture automatically.

## Editing an assembly later

The **Edit Assembly** form works the same way. You reach it from a bundle line's breakdown. One search over parts and assemblies sits at the top. Picking a result adds it to the assembly immediately at quantity 1. Adjust quantities right in the items list. Changes save when you leave the field. To change a bundle price, **click the price itself**, type the new number, and press Enter. Escape backs out without saving.

### Which price the line uses

Each bundle price in **Edit Assembly** has a **Use for takeoff** radio. The marked one is the price the fixture's line is at now. A line under the prices says the same in words.

:::steps

1. To put another price on the line, pick its radio. The line changes at once.
2. To add a price, pick the supply house, type the amount and press **Add**.

:::

When you add the only price, it goes on the line by itself. The line under the prices says that it did. A second price moves nothing. Pick its radio if you want it.

Sometimes no radio is marked. Then the line is at a figure no supply house here quotes. Pick a price to use it.

## Bundle prices that are not in use

A fixture can hold part lines that match an assembly a supply house has quoted whole. The takeoff then adds up the parts, and the house's price sits unused. A row above the takeoff tells you when a bid has any.

:::steps

1. Open the bid's **Takeoffs** tab. Look for the row that says fixtures have a bundle price that is not in use.
2. Press **See the fixtures**. Each fixture shows what its part lines add up to and what the supply house quotes.
3. Press **Use** with the price beside a fixture. One bundle line at that price replaces its part lines.

:::

The press at the top of the list takes every fixture that has one bundle price. A fixture that two supply houses quote is held from it. Pick the price you want on that fixture's own row.

Both figures are for one fixture. A house's price can be higher than the parts when a part line has no price yet. The row says so, and the choice is yours.

Nothing changes until you press. A fixture drops off the list when its part lines no longer match the assembly. On a sent bid the list shows the figures only. Press **Revise** on Pricing first. On a bid with versions, only a version that was sent is held.
