# 20261129054500_document_builder_link_visitor.sql (2026-11-29, v2.8873)

Two columns on `document_builder_link_opens`, for the same visitor twice and for a try at a closed link. Punch list #416, parts 4 and 5, both decided on 2026-11-24 and built in run 10 on the managing session's go. The migration ships alone and is pushed before any page sends a mark.

**Applied** to prod on 2026-11-29 at 09:58 UTC with `bash scripts/db-push.sh`, after #10255 merged, in one push with `20261129050000` and `20261129052000`, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,531 versions applied against 1,531 files on `origin/main` at 15:41 UTC that day, this version among them (read in the docs pass after #10223).

## What it makes

Every statement is safe to run twice. It writes no row.

| Column | What |
|---|---|
| `visitor` | The browser's mark: random letters the link's page made on its first open and kept in that browser, sent with every open. One mark a browser, across links. 16 to 64 letters, digits, `_` or `-`. Null for a signed-in open, for a preview and for a browser that sent none |
| `tried_closed` | `boolean NOT NULL DEFAULT false`. True for a try at a link that was off |

- **Three checks.** The mark's shape. A mark only where there is no account (`visitor IS NULL OR user_id IS NULL`), as the address and the browser are kept. A try was shown nothing (`NOT tried_closed OR revision IS NULL`).
- **One index**, `document_builder_link_opens_visitor_idx`, on the mark where there is one. The card reads by mark to say a browser also opened another job's sheet.

Who reads and who writes are as they were: a dev reads by the table's own policy, and only the edge function writes, with the service role. No table is made, so the four fence calls are not owed.

## Safe under what is deployed

`document-builder-link` as deployed names its columns on every read and writes neither new column, so every row it writes is an open with no mark. Both columns have a default. The checks pass on every row there is: none has a mark, and none is a try.

## The order after it

1. Push this file alone, once it is on `main`.
2. The next PR, then one deploy of `document-builder-link`. The new function reads the old shape too, so a deploy before the push would still show the list of opens, with no marks and no tries kept.

## Proved, and not

- **On a scratch Postgres 15**, with the Document builder's own four migrations over stubbed helpers: this file runs twice; an old row reads as an open with no mark; a mark and a try land; a short mark, a mark with a space, a mark on an account's open and a try with a revision are each refused by its own check; the index is partial.
- **Against the whole schema:** not on the machine that wrote it, which has no Docker running. The SQL beds workflow applies every migration, this one among them, on the PR.
- **Nothing on prod.**
