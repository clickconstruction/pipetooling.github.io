# 20261210030300_gc_office_names_gc_project_superintendents.sql (2026-12-10, v2.9649)

The GC office team names a GC project's superintendents ([v2.9649](../recent-features/v2.9649.md), finding 1084, punch list #494).

## Why

A GC project made the app's way has no owning master: `gc_create_project` writes `projects` with `master_user_id` empty. `can_access_project_row` answers no for such a project before it reads anything else, and the three policies on `project_superintendents` all ask it. So **Add superintendent** on Projects was refused on every GC project, for every role. v2.9638 tells a GC project's superintendents of a signed change order and an answered RFI, and with nobody to name it told nobody.

## What it changes

Three permissive policies on `project_superintendents`, each beside the one that stands, for a project that has a `gc_projects` row:

- **`gc_office_reads_gc_project_superintendents`** (`SELECT`).
- **`gc_office_adds_gc_project_superintendents`** (`INSERT`).
- **`gc_office_removes_gc_project_superintendents`** (`DELETE`).

Each asks `public.gc_office_team()` and that `gc_projects` holds the row's project, the same two tests as *GC team sees GC projects* on `projects`.

## What a reader should know

- **`can_access_project_row` is not touched.** Who reads a project, a job or a bid is as it was. A project with no `gc_projects` row is as it was, a project with no master included.
- **The team is `gc_office_team()`**: dev, the leaders, the assistants, the controller and estimators. The old three policies name four roles and no estimator. On a GC project an estimator may now read, add and remove at the database. Projects shows the press to dev, the leaders and the assistants.
- **What a row gives its superintendent is unchanged.** No rule that reads this table is touched. `can_access_project_row` still answers no on a GC project for the person named, because the project has no master.
- **The restrictive fences stand.** The read-only, twin and archived fences on the table are restrictive, and a permissive policy cannot pass them.
- **Safe for the client already live, in either order.** It sends the same insert and delete. No row changes.

## Locks

`CREATE POLICY` takes a brief lock on `project_superintendents`, a small table. `lock_timeout` is 3 seconds, so a busy moment fails fast. Each policy is dropped if it exists and made again, so a second run changes nothing.

## Checked

On a throwaway local Postgres 15 with stubs (not the app's schema, and not its Postgres 17): the finding before, the migration twice, then 19 checks as eight made-up people. The office adds, reads and removes on a GC project. A helper, a sub and a superintendent gain nothing. A project with no master and no `gc_projects` row is still refused. A plumbing project keeps its four roles. A restrictive fence still refuses.
