# 20261202120756_on_site_ledger_value.sql (2026-12-02, v2.9127)

A site's ledger value, and site prices read by the office alone.

## What it does

1. **`on_site_can_read_money()`**: may the caller read the money of a site's materials. The office roles: dev, master_technician, assistant, controller. Never primary, the client-side login.
2. **`on_site_can_set_multiplier()`**: may the caller set or undo a site's multiplier. dev and controller.
3. **`on_site_multipliers`**, one row per answer:
   - **`development_id`** or **`job_id`**: where the answer belongs, as a price does. One of the two, never both and never neither (`on_site_multipliers_scope_check`).
   - **`multiplier`**: `numeric(6, 2)`, above 0 and at most 20 (`on_site_multipliers_range_check`).
   - **`why`**: the reason in the words of the person who set it, 1 to 300 characters once trimmed (`on_site_multipliers_len_check`). A number with no reason is not kept.
   - **`by_user_id`** (the caller by default), **`by_name`**, **`at`**.
   - Two partial indexes serve the one read: the newest answer of a scope.
4. **The three policies of `on_site_prices`** (select, insert, delete) are dropped and made again on `on_site_can_read_money()` in place of `on_site_can_tie_parts()`.
5. **The read of `on_site_removed_answers`** is made again: a removed price is read by `on_site_can_read_money()`, a removed tie by that helper or `on_site_can_tie_parts()` as before.

**The newest answer of a scope is the one read** (`latestMultiplier` in `src/lib/materials/siteLedgerValue.ts`). A second multiplier is a second row, and deleting it lets the first stand again.

**The multiplier touches one figure.** The site screen's Ledger value tile is Worth times it, worked out after the Worth total. No price, no shortfall and no movement reads it.

## Who may do what

- **Read** `on_site_multipliers`: `on_site_can_read_money()` on a scope `on_site_can_read_ties(development_id, job_id)` lets the caller read.
- **Insert**: `on_site_can_set_multiplier()`, in the caller's own name, on the same scopes.
- **Delete**: `on_site_can_set_multiplier()` on the same scopes. Undo is a delete.
- **Update**: nobody. `authenticated` holds `SELECT`, `INSERT` and `DELETE`; `anon` holds nothing.
- **`on_site_prices`**: read, insert and delete by the office roles. A primary, who held all three by the table's rules and reached no screen that used them since v2.8060, now holds none.
- **`on_site_part_ties`** is unchanged: a tie is a name, not money.

The migration ends with the four fence calls, since it creates a table.

## Locks

A new table takes no lock on a live one beyond the brief ones its two foreign keys take on `developments` and `jobs_ledger`. Dropping and making a policy takes a brief exclusive lock on `on_site_prices` and on `on_site_removed_answers`, two small tables of a site's answers. `SET lock_timeout = '3s'` makes a busy moment fail fast.

## Release order

The client reads `on_site_multipliers` on the office's site screen, so **push right after the merge**: until the push the Ledger value tile says the multiplier did not load, and nothing else on the screen changes. The policy change needs no client.

## How to check it after the push

- `select count(*) from public.on_site_multipliers` answers 0.
- `select polname, pg_get_expr(polqual, polrelid) from pg_policy where polrelid = 'public.on_site_prices'::regclass` names `on_site_can_read_money()` in all three.
- As a dev on Jobs → Materials, open a site: the Ledger value tile reads *Not set* and offers the multiplier as a press.

**Applied** to prod on 2026-12-02 at 12:40 UTC by `bash scripts/db-push.sh` from a checkout of `main` at #10561's merge: this file alone was pending and was applied. Read back the same minute: the drift check reads 1,545 local files and 1,545 remote versions, fully applied; `on_site_multipliers` holds 0 rows and carries the same seven restrictive fences as `on_site_prices`; the three policies of `on_site_prices` and the read of `on_site_removed_answers` name `on_site_can_read_money()`.
