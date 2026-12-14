---
title: read the margin breakdown for a bid line
category: Office
roles: dev, master_technician, assistant, estimator
keywords: margin, breakdown, per unit, unit price, extended price, pricing tab, profit, sale price, materials, labor, tax
order: 81
---
On Bids → Pricing, you can check how a line’s material, tax and labor add up to its cost.

## Open the breakdown

Select the amount in **Cost/unit** or the **ⓘ** at the end of the row.
Choose **Takeoffs** in the breakdown to check the selected part and its price before tax.

## How to read the amounts

- **Per unit** is the figure for a single fixture or tie-in.
- **Total** is the same figure multiplied across the line's full count. The count is shown in the header, for example {{chip:gray|12 units}}.

From top to bottom:

1. **Revenue** is the Sale Price per unit and the extended total. Extended means multiplied by the count.
2. **Our cost** is Materials, Tax and Labor, with a costed subtotal. An applied quote replaces the takeoff amount on that row. Tax appears when it adds to your cost.
3. **Profit** is Revenue minus Our cost, in both columns.
4. **Margin** is Profit ÷ Revenue. It sits in a colored band that matches the grid's flag colors. Green is 40% or better, yellow below 40%, red below 20%.

:::example Why the price looks different
One foot of pipe costs $5.85 before tax. With 8.25% tax it costs $6.33.
The total for 24 feet is $151.98. Pricing rounds each amount for display after calculating the total.
:::

:::example a 12-count fixture
Sale Price $450.00 per unit → $5,400.00 total. Costs add to $214.50 per unit → $2,574.00 total. Profit is $235.50 per unit, and the band shows **52.3%** in green.
:::

## Special cases

- **Fixed-price lines** aren't multiplied by count. The Per unit column shows *—* for the Sale Price. A note explains the total is flat.
- **Count of 1** hides the Per unit column, since it would repeat the total.
- **No Takeoffs cost yet** shows an amber note. It warns that the figures only use costs entered so far. The real margin will be lower once the fixture's parts are added in Takeoffs.
