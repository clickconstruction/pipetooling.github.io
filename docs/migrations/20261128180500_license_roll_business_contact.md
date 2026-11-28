# 20261128180500_license_roll_business_contact.sql (2026-11-28, v2.8769)

State roll, a way to reach a responsible master (punch list #411; plan `to-dos/state-roll-contacts/plan.html` on branch `claude/state-roll-contacts-512a98`). Four columns on `license_roll`. It ships alone, ahead of the pull that fills them and the sheet that shows them, so the merge holds no deploy.

## Why

The owner asked on 2026-11-28 for a way to reach the people on the roll. A pilot of ten people the same day, drawn at random, found a phone for two and a mailing address for two. Every one came from the board's own responsible master file or from a permit already held. Twenty searches of the open web added nothing.

The board's responsible master file carries `ADDR1`, `ADDR2`, `ADDR3`, `CITY`, `STATE` and `PHONE` beside `PLUMB_COMPANY`. The pull has read the file since v2.8164 and kept only the company and the day the insurance ends. [`20261121140000_license_roll`](./20261121140000_license_roll.md) says so under *What is not kept*. This file takes that line back for the address and the phone.

## What it adds

| Column | What it holds |
|---|---|
| `license_roll.business_address` | `ADDR1` to `ADDR3` as the state writes them, joined with a comma. Empty when the file gives none. |
| `license_roll.business_city` | `CITY`. |
| `license_roll.business_state` | `STATE`, two letters. |
| `license_roll.business_phone` | `PHONE`: ten digits when the state wrote a plain US number, else the state's own text. |

- Each is `text NOT NULL DEFAULT ''`, as `company` is. They are empty on every row that is not a responsible master's, and on the responsible master rows whose file line gives none, about half.
- The ZIP of the address is the row's `zip`, which a responsible master's row has always carried.
- The table's comment is rewritten to say what the row now carries.
- No table, policy, grant or function changes. Who reads is the Hiring switch, through `user_can_read_license_roll()`, as for every other column. The pull writes with the service key.

## What these are, and are not

- **They are what the board publishes for the company.** The board calls the list *the last known company name associated with the Licensee*.
- **For a one-person shop the address on file may be a home.** Nothing in the file says which. A screen shows it as the state's and does not call it checked.
- **They are not a person's home address, home phone or email as the state holds them.** Tex. Gov't Code § 552.11765 closes those, and they are in no file.
- **A journeyman, a tradesman and a plain master get nothing.** Their files end at ZIP, county and endorsements.
- **Leave off still removes everything.** `license_roll_leave_off()` deletes the person's rows, and these columns go with them.

## One statement

The four columns are added in one `ALTER TABLE`, so the table is locked once, for an instant. A constant default rewrites no row. `lock_timeout` is 3 seconds, as every migration's.

## Applying it

`supabase db push`, once the file is on `main`. Then regenerate `src/types/database.ts`. Nothing read or wrote the columns until the pull and the sheet shipped in v2.8771, with `license-roll-pull` deployed after that merge.

## To check it

```sql
SELECT column_name, data_type, column_default, is_nullable
  FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'license_roll' AND column_name LIKE 'business_%'
 ORDER BY 1;                                                              -- four rows, text, '', NO
SELECT count(*) FROM public.license_roll WHERE business_phone <> '';     -- 0 until the pull is deployed and runs
```

**Applied** to prod by 2026-11-28: `npm run check:migration-drift` read 1,515 versions applied against 1,515 files on `origin/main`, this version among them (read in the docs pass after #10121); types regenerated in #10132. `license-roll-pull` and `dev-mcp` read current the same day (`EDGE_DRIFT_GRACE_HOURS=0 npm run check:edge-drift`, all 203 functions).
