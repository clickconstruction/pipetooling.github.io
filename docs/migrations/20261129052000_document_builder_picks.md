# 20261129052000_document_builder_picks.sql (2026-11-29, v2.8851)

The ground for a GC sending their picks from a walked builder. Punch list #404, step 10, the owner's call of 2026-11-24 written on card #416: *build it*. The migration ships alone, and nothing reads or writes what it makes until the function and the screens of the next PR. The push waits on its own yes.

**Applied** to prod on 2026-11-29 at 09:58 UTC with `bash scripts/db-push.sh`, after #10244 merged, in one push with `20261129050000` and `20261129054500`, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,531 versions applied against 1,531 files on `origin/main` at 15:41 UTC that day, this version among them (read in the docs pass after #10223).

## What it makes

Every statement is safe to run twice. It writes no row and no words.

- **`document_builders.gc_picks`**, a new column, `boolean NOT NULL DEFAULT false`. False is look only, which is what every GC has today. A dev switches it under the table's own update policy. The stamp trigger does not name it, so a switch changes no draft, no revision and no draft number.
- **`document_builder_picks`**, a new table. One row each time a GC sends their picks:

| Column | What |
|---|---|
| `send_id` | The send they came from, `ON DELETE CASCADE`. A send already names the builder, the customer and the job it is about, so the picks name none of their own |
| `revision` | The builder's published revision they walked, 1 or more |
| `settings` | What they picked, whole: `{off, basis, topics}`. An object, 8,000 characters at most |
| `notice_read_at` | When they ticked the box on the first page |
| `sent_at` | The day |
| `read_at`, `read_by`, `read_by_name` | The office read it. The name is kept beside the account, which may later be removed |

- **Its policy**: `document_builder_picks_select`, to the signed-in role, on `is_dev()`. Insert, update and delete are revoked from the signed-in role and everything from `anon`. The service role writes it. The four fence calls close the migration.
- **`document_builder_picks_mark_read(p_id)`**, new, a definer's function for the signed-in role. It stamps the row once with who and when, and a second call answers the first reader. It answers `{id, read_at, read_by_name}`.

## What marking picks read is held to

`document_builder_picks_mark_read` raises in words, in this order:

| Refusal | When |
|---|---|
| *Sign in to mark picks as read.* | Nobody is signed in |
| *This account is archived.* | The caller has left |
| *A digital twin cannot mark picks as read.* | The caller is a twin |
| *Only a dev reads a GC's picks while the Document builder is built.* | Any role but `dev` |
| *Training mode is read-only. Nothing was changed.* | The caller is in training |
| *Those picks are gone.* | No row has that id |

## What the database does not hold

The rules of a send of picks are the portal function's, where they are tested: the send is the page's own customer's and still on their page, the builder is published and lets picks be sent, the picks are on the revision that is live, each topic sits on a stop the builder has, and six an hour from one send. The table's own checks hold the shape only.

## Safe under what is deployed

Nothing deployed reads `gc_picks` or the new table. The Document builder's screens select their columns by name, and the functions `customer-portal`, `document-builder-send` and `document-builder-link` do the same, so a new column changes no answer. Either order of this push and any other open push is fine: it touches `document_builders` with one `ADD COLUMN` that has a constant default, which rewrites no row.

## The order after it

1. Push this file alone, once it is on `main`.
2. A types PR, so `src/types/database.ts` names the column, the table and the function.
3. The next PR's two functions, `customer-portal` and `submit-portal-request`, deployed after its merge. Until a dev switches a builder to *Look, then send their picks*, every GC's page reads as it does today.

## Proved, and not

- **Proved on a scratch Postgres 15**, with the Document builder's own three migrations over stubbed helpers: this file runs twice, and the bed's scenario passes, 31 checks.
- **The bed**: `npm run test:pg:document-builder-picks` (`scripts/pgtest-document-builder-picks.sh`, `supabase/tests/document_builder_picks/`), listed in `scripts/sql-beds.txt`. It was not run against the whole schema on the machine that wrote it, which has no Docker running. The SQL beds workflow runs it on the PR.
- **Not proved**: anything on prod. The fences' own policies on the new table are the four functions' work, and are read back after the push.
