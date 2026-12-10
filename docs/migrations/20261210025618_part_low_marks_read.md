# 20261210025618_part_low_marks_read.sql (2026-12-09, v2.9647)

The office's low marks, read by every signed-in seat ([v2.9647](../recent-features/v2.9647.md), punch list #503).

## Why

The mark lives on the part (`material_parts.low_mark`, [20261210024942](20261210024942_part_low_mark.md)). Seven roles read the parts book. A helper and a subcontractor read no row of it, and theirs is the screen at the box. The owner's word of 2026-12-10 on a function that lets them see the mark: *Yes, add it*.

## What it changes

- **`part_low_marks()`**: part id and mark for every part that carries a mark. No name, no price, no other column. SECURITY DEFINER, STABLE, plain SQL, a thousand rows at most.

## What a reader should know

- **Who it answers.** A signed-in person with a row in `users`. `EXECUTE` is revoked from anon, who cannot call it. The service role carries no person, so it reads nothing through it.
- **An archived caller reads nothing**, by `caller_is_archived()`, as the archived fence has it on every table.
- **A person in training mode and a digital twin read the marks.** Both fences close writes, and this is a read.
- **It writes nothing**, so it runs over GET in a read-only transaction.
- **Safe for the client already live.** No client calls it before this push. The client that ships with this file calls it from no screen yet: the Running low lists take it in the next PR.
- **Push it after `20261210024942`**, which adds the column it reads. One `db push` applies both in order.

## Checked

Both files were run twice on a throwaway local Postgres 15 with stub tables, then read as an office seat, a helper, an archived helper, a signed-in caller with no `users` row, anon and the service role. The stub is not the app's schema and 15 is not the app's 17, so it proves the SQL and its rule, not its fit.

## Locks

None on a table. `CREATE OR REPLACE FUNCTION` takes a lock on the function's own catalog row.
