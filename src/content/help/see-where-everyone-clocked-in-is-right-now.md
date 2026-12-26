---
title: see where everyone clocked in is right now
category: Office
roles: dev, master_technician, assistant, controller, superintendent, primary
keywords: map, clocked in, currently in, on the lot, away from the job, miles away, where a clock in was pressed, nobody is followed, call, satellite, streets, time, older photos, where is everyone, who is where, crew locations, job map, dispatch, directions, travel time, drive time, distance to office
---
The Currently In bar has a Map button. You press it to see everyone clocked in right now, placed on a map by their job or bid.

The **Currently In** bar sits on the Dashboard, on People → Hours and on Quickfill. Its {{button:outline|Map}} button sits in its control cluster, next to the other small controls. It opens **Where everyone is**. That is the people clocked in right now. Each is placed on the map by the job or bid they are clocked on.

## Reading the map

**A pin is a job, not a person.** Everyone clocked on one job shares a pin. The number on it is the head count. If you approve hours, the number leaves out anyone who clocked in away from the job. See [Who is on the lot, and who is away](#who-is-on-the-lot-and-who-is-away). Jobs are {{chip:blue|blue}}, bids {{chip:purple|violet}}. These are the same colors as the Dashboard and Bid Board maps. The office is the navy diamond with its distance ring. Anyone clocked on the office job sits there rather than on a pin of their own.

:::example A Tuesday at 11:45
Seven people in. Nathaniel and Hazel share the Vellano Pinpoint pin with a **2** on it, three other jobs have one pin each, Naomi is on the office diamond, and Emmett — clocked in with no job yet — is named under the list with an Assign button.
:::

## Who is on the lot, and who is away

If you approve hours, the map says where each clock in was pressed. Tap a pin to read its people. A person who clocked in on the lot reads {{chip:green|on the lot}}. A person who clocked in farther than a quarter mile from the job gets an amber line. The line says how far, what the person answered and what they pressed next. It ends in a **Call** press.

The number on the pin counts only the people whose clock in was not away from the job. In the list, a person who is away reads in amber, like **4 mi away**. A person whose place is not known stays in the count. You never see a line about yourself.

If you do not approve hours, the pin counts everyone clocked on the job, as before.

Under the map a line reads *A place is kept when a person presses. Nobody is followed between presses.* That is the whole rule. The app keeps a place at clock in, at clock out and at **I'm here**. It keeps none in between.

:::example Two people on one job

Marco and Dana are both clocked on Cedar Hollow Lofts. Marco clocked in on the lot. Dana clocked in at the supply house, 4 miles away. The pin reads **1**. Tap it. Marco's row reads {{chip:green|on the lot}}. Dana's row has the amber line and **Call**.

:::

## The stops beside the map

The list on the right is the same people regrouped by place, most people first. Each stop shows the job, its address and the miles from the office. Then it shows who is there and for how long. You tap a stop to select its pin. You tap a pin to see its people.

- {{button:outline-blue|Open job}} opens the same job window the strip's rows open. For a bid, {{button:outline-blue|Open bid}} goes to the Bid Board instead.
- {{button:outline-blue|Directions}} opens the address in Google Maps, ready to navigate.

**Not on a job** lists anyone clocked in with no job or bid. They are never guessed onto the map. You use the {{button:outline-blue|Assign}} door there, which is the strip's own. They move onto their pin as soon as it saves.

## Travel times to the office

The miles beside each stop are straight-line at first, so opening the map costs nothing. You press {{button:outline-blue|Travel times}} in the header. On a phone, it sits on the line under the title. Every stop on the map is then routed to the office. The line becomes ***20 mi · 32 min to the office***. It reads that way in the list, in the pin's card and on the phone bar. It is one lookup per job, not per person. The answers are kept for the page, so pressing again only routes stops that are new. A stop the router cannot answer shows an estimate marked ≈. The estimate is the straight line × 1.3 at 35 mph. The footer says how many were routed and how many estimated.

## Satellite, Streets and Time

Three presses sit on the map. **Streets** is the road map it opens on. **Satellite** is a photo from above.

Tap a stop, then tap **Time** to see that site on earlier days. The pins still show who is there now. [See a place on a map on an earlier day](/help/see-a-place-on-an-earlier-day) shows how.

## It moves on its own

The map reads the same live feed as the Currently In bar. So it changes as people clock in and out. The header shows the time and *live*. There is nothing to refresh. Closing and reopening it costs nothing.

## On a phone

The map opens as a full-screen sheet. You tap a pin and that stop shows as a bar under the map with two big buttons. The other stops are listed beneath. You close with ✕.

## The Currently In bar on a phone

On a phone each person clocked in is a row. Their name and their hours today lead the row. The session and the job sit under them. A long job name wraps onto a second line, so nothing is cut off.

**Map**, **My Team** and **Company** stand in a band over the rows. Every button is tall enough for a thumb.

## A job with no map location yet

A job whose address has not been placed yet is named under the map as *1 job has no map location yet*. A link there lets you still open it. The address is looked up in the background the first time any map needs it. For the everything-view with filters, you use *Open the full map ›* in the footer.
