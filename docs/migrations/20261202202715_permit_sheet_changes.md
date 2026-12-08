# 20261202202715_permit_sheet_changes.sql (2026-12-02, v2.9223)

The table behind the sheet of what we want on Permits (punch list #464, step 2). A migration alone: no client reads it yet.

## What it does

**`permit_sheet_changes`**, one row a change a person keeps on the sheet:

- **`key`**: which value of the sheet, such as `want_usd`, `acceptable_miles` or `want_kinds`. Lower case, digits and underscores, at most 60 characters (`permit_sheet_changes_key_check`). The table does not list the keys. The client names the ones it reads and leaves out one it does not know, so a new line of the sheet needs no migration.
- **`value`**: the value kept, as JSON: a number, a yes or no, or a list of picks. Never JSON null, and at most 2,000 characters as text (`permit_sheet_changes_value_check`).
- **`previous`**: the value it stood at before, so the record can say what a change went from. Null when the client did not say.
- **`undoes`**: the row this one undoes, when it is an undo. A foreign key to the table itself.
- **`changed_by`** (the caller by default) and **`changed_at`** (now by default).
- One index, `(key, changed_at DESC)`, for the one read.

**The sheet as it stands is the newest row of each key.** A key with no row reads today's rules, the constant `TODAYS_SHEET` in `src/lib/research/permitBand.ts`. So the table opens empty, the first fill is the constant, and nothing sorts differently until a person keeps a change.

**The table is its own record.** Nobody updates a row and nobody deletes one, as on `builder_marks`. An undo is one more row that puts the earlier value back and names the row it undoes. Who changed what, and when, is read straight off the rows.

The card says *one row a line of the sheet, and a record of each change*. One table does both: the newest row of a key is the line, and every row is the record.

## Who may do what

- **Read**: `user_can_research_permits()`, the people who read permits: a dev, the owner, an assistant, the controller and every estimator.
- **Insert**: the same people, the owner's two answers of 2026-12-01 under the card's call 6. A row is kept in the caller's own name (`changed_by = auth.uid()`) and dated within a minute of the moment it is kept, so nobody writes a row dated ahead to pin a value.
- **Update, delete**: nobody. `authenticated` holds `SELECT` and `INSERT` alone, and `anon` holds nothing.
- A login that is deleted leaves its rows, with `changed_by` null.

The migration ends with the four fence calls, since it creates a table.

## Locks

A new table takes no lock on a live one beyond the brief one its foreign key takes on `users`. `SET lock_timeout = '3s'` makes a busy moment fail fast.

## Checked before it shipped

Applied twice to a throwaway Postgres 15 with stub tables, then nineteen checks of who may do what: a researcher's insert and read, an insert in another's name, one with no name, one dated a year ahead and one dated a day back (each refused by the policy), a login that cannot research (refused, and it reads no row), an update and a delete (permission denied), anon (permission denied), JSON null, a key with a space and a value past 2,000 characters (each refused by its check), an undo row, an undo of a row that does not exist (refused by the foreign key), the newest row of each key, and a deleted login's rows. The stub is not the app's schema and Postgres 15 is not the app's 17, so it proves the SQL's logic and not its fit. The dry run at the push still counts.

## Release order

No client calls the table yet, so the push waits on nothing and nothing waits on the push. The sheet's screen is the next pull request.

**Applied** to prod by 2026-12-07: `npm run check:migration-drift` read 1,573 local files against 1,573 remote versions, fully applied, this version among them (run in the docs pass after #11028).
