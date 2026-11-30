# 20261129170223_storage_training_fence.sql (2026-11-29, v2.8941)

Training mode reaches file storage. Finding 536, found while reading another migration's bucket policies before its push. Three restrictive policies on `storage.objects` and nothing else.

**Applied** to prod on 2026-11-29 with `supabase db push`, in the ledger by the database lane's read of 20:32 UTC that day; `npm run check:migration-drift` read 1,537 versions applied against 1,537 files on `origin/main` at 03:10 UTC on 2026-11-30, this version among them (read in the docs pass after #10291).

## Why

A person flagged `users.read_only` is in training mode: they read what their role reads and change nothing. The restrictive policies that say so were swept onto every table of the public schema by `20260713090000_read_only_training_mode.sql`. That file's head lists what the sweep left out, and `storage.objects`, the table behind every bucket, is on the list.

So a bucket's own write policy had to say `NOT is_read_only()` each time one was written. Most did not.

**Read on prod at 17:00 UTC on 2026-11-29**, one `SELECT` on `pg_policies`:

| What | Count |
|---|---|
| Policies on `storage.objects` | 75 |
| Restrictive ones | 1, `archived_fence` |
| Policies that let a role add, replace or remove a file | 44 |
| Of those, the ones that name `is_read_only` | 6, in four buckets |
| The ones that do not | 38, in 21 buckets: 37 for the signed-in role and 1 for the service role |

So a person in training could add a file wherever their role may, while the row beside it was refused. They could also replace or remove a file that a real row points at. A removed file is the worse case: the row stays and opens nothing.

Four accounts on prod are in training mode today, read through the dev seat: three estimators and one assistant.

## What it adds

| Policy on `storage.objects` | For | Rule |
|---|---|---|
| `read_only_users_cannot_insert` | INSERT, `authenticated`, restrictive | `NOT is_read_only()` |
| `read_only_users_cannot_update` | UPDATE, `authenticated`, restrictive | `NOT is_read_only()`, before and after |
| `read_only_users_cannot_delete` | DELETE, `authenticated`, restrictive | `NOT is_read_only()` |

A restrictive policy is ANDed with whatever a bucket's own policies allow. So one fence covers every bucket, the ones made out of band and the next one made. Nothing about a bucket has to be remembered.

The names are the public schema's own, so one search finds every place the rule stands. Each rule is written `(SELECT NOT public.is_read_only())`, as `archived_fence` writes its own, so it is worked out once a statement.

## What stays

- **Reads.** A training account reads and downloads as before. No policy here is for `SELECT`, and a signed link is made from a read.
- **The service role.** It passes row security, so every edge function stores and removes files as it did.
- **Nobody signed in.** `is_read_only()` is false without a sign-in, and the fence is for the `authenticated` role.
- **The two writes training mode lets through**, a clock punch and a note to the dev. Read in the client on 2026-11-29: neither stores a file.
- **Every bucket's own policies.** The six that already say `NOT is_read_only()` say it twice now, which changes nothing.

## What a person meets

A teammate in training mode who uploads, replaces or removes a file is refused where a bucket let them before. That is the rule training mode already states, reaching the one place it did not.

## Locks

`CREATE POLICY` and `DROP POLICY` take a brief exclusive lock on `storage.objects`. The file starts with `SET lock_timeout = '3s';`, so a push that meets a long upload fails fast and is tried again.

## Read before the push

```sql
SELECT policyname, cmd, permissive, roles::text AS roles FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects' AND (permissive = 'RESTRICTIVE' OR policyname LIKE 'read_only_users_cannot_%') ORDER BY 1;
```

Expected: one row, `archived_fence`, `ALL`, restrictive.

**Read on prod 2026-11-29 17:05 UTC, before the push:** one row, `archived_fence`, `ALL`, restrictive, for `{authenticated}`. As expected.

## Read after the push

The same statement. Expected: four rows, `archived_fence` and the three new names, each restrictive, the three for `{authenticated}` and for `DELETE`, `INSERT` and `UPDATE`. Then:

```sql
SELECT policyname, qual, with_check FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'read_only_users_cannot_%' ORDER BY 1;
```

Expected: each rule reads `NOT is_read_only()` inside a sub-select; the insert has it in `with_check` alone, the delete in `qual` alone, the update in both.

## Proved, and not

`supabase/tests/storage_training_fence/20_scenario.sql`, run by `npm run test:pg:storage-training-fence` and by CI's SQL beds on the PR. In a bucket made for the bed, whose own policies let every signed-in account read and write:

- `storage.objects` carries the three fences, restrictive, for the signed-in role, and none of them is for a read;
- an estimator adds, replaces and removes a file;
- an estimator in training, the same role with the flag on, reads the file and is refused all three;
- the service role adds and removes a file while that account is the one signed in;
- the mutant: with the insert fence dropped inside a savepoint, the training account's file lands.

**The bed was not run on the Mac that wrote it**: it has no Docker. CI's bed leg on the PR is its first run. Every other bed runs on the PR too, so a bed that counted on a training account storing a file would fail there.

**Not proved by a bed:** the Storage service's own calls. A bed writes rows of `storage.objects`; it does not upload through the Storage API. The API adds, replaces and removes a file as the signed-in role by those same three commands, and reads by a `SELECT`. One look after the push settles it: a training account opens a file it could open before.
