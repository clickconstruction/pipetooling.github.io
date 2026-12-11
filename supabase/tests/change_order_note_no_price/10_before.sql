-- The note a change order leaves on its job carries no amount (finding 1081, punch list #494, migration
-- *_change_order_note_no_price). This file opens the transaction and stores what the database held before: notes in
-- the old words, with an amount, beside a note a person typed. The bed's script runs the migration next, inside the
-- same transaction, and then 20_scenario.sql, which rolls everything back. See
-- scripts/pgtest-change-order-note-no-price.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

-- Rosa is the assistant who presses Put on job. Mo is the master the rows belong to. Hector is a helper on J1's crew.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000001081a03', 'rosa@noprice.test'),
  ('00000000-0000-0000-0000-000001081a07', 'mo@noprice.test'),
  ('00000000-0000-0000-0000-000001081a09', 'hector@noprice.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-000001081a03', 'rosa@noprice.test', 'Noprice Rosa', 'assistant', false, false),
  ('00000000-0000-0000-0000-000001081a07', 'mo@noprice.test', 'Noprice Mo', 'master_technician', false, false),
  ('00000000-0000-0000-0000-000001081a09', 'hector@noprice.test', 'Noprice Hector', 'helpers', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-000001081b01', 'No Price Note Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-000001081c01', '00000000-0000-0000-0000-000001081a07', 'Harlow Test Homes');

-- J1 has a crew and takes two change orders. J2 takes an estimate that is not a change order.
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, customer_id, bill_to_party, revenue, payments_made, status) VALUES
  ('00000000-0000-0000-0000-000001081f01', '00000000-0000-0000-0000-000001081a07', '00000000-0000-0000-0000-000001081b01', '10811', 'No price bed J1', 'Harlow Test Homes', '00000000-0000-0000-0000-000001081c01', 'customer', 1000, 0, 'working'),
  ('00000000-0000-0000-0000-000001081f02', '00000000-0000-0000-0000-000001081a07', '00000000-0000-0000-0000-000001081b01', '10812', 'No price bed J2', 'Harlow Test Homes', '00000000-0000-0000-0000-000001081c01', 'customer', 1000, 0, 'working');
INSERT INTO public.jobs_ledger_team_members (job_id, user_id) VALUES
  ('00000000-0000-0000-0000-000001081f01', '00000000-0000-0000-0000-000001081a09');

INSERT INTO public.estimates (id, master_user_id, created_by, status, doc_kind, title, change_order_fields, total_cents, job_ledger_id, contract_job_id) VALUES
  -- A signed change order that says what changed, one that has only a title, and a signed estimate with neither.
  ('00000000-0000-0000-0000-000001081e01', '00000000-0000-0000-0000-000001081a07', '00000000-0000-0000-0000-000001081a07', 'customer_accepted', 'change_order', 'Drain', '{"description_of_change": "Move one floor drain two feet east"}'::jsonb, 15000, NULL, NULL),
  ('00000000-0000-0000-0000-000001081e02', '00000000-0000-0000-0000-000001081a07', '00000000-0000-0000-0000-000001081a07', 'customer_accepted', 'change_order', 'Add a hose bib', '{}'::jsonb, 12500, NULL, NULL),
  ('00000000-0000-0000-0000-000001081e03', '00000000-0000-0000-0000-000001081a07', '00000000-0000-0000-0000-000001081a07', 'customer_accepted', 'estimate', '', NULL, 40000, NULL, NULL);

-- What the database held: three notes the old function wrote, one a person typed with a dollar sign in it, one that
-- quotes the old words mid-sentence, and one already in the new words.
INSERT INTO public.jobs_ledger_thread_notes (id, job_id, author_user_id, body, created_at) VALUES
  ('00000000-0000-0000-0000-000001081d01', '00000000-0000-0000-0000-000001081f01', '00000000-0000-0000-0000-000001081a03', 'Change order #52 applied: +$2,450.00 — Move the cleanout', now() - interval '6 minutes'),
  ('00000000-0000-0000-0000-000001081d02', '00000000-0000-0000-0000-000001081f01', '00000000-0000-0000-0000-000001081a03', 'Change order #53 applied: -$125.50', now() - interval '5 minutes'),
  ('00000000-0000-0000-0000-000001081d03', '00000000-0000-0000-0000-000001081f01', '00000000-0000-0000-0000-000001081a03', 'Estimate #7 applied: +$1,000,000.00 — Whole house', now() - interval '4 minutes'),
  ('00000000-0000-0000-0000-000001081d04', '00000000-0000-0000-0000-000001081f01', '00000000-0000-0000-0000-000001081a03', 'We applied: $20 of sealant', now() - interval '3 minutes'),
  ('00000000-0000-0000-0000-000001081d05', '00000000-0000-0000-0000-000001081f01', '00000000-0000-0000-0000-000001081a03', 'FYI Change order #52 applied: +$2,450.00 is what the paper said', now() - interval '2 minutes'),
  ('00000000-0000-0000-0000-000001081d06', '00000000-0000-0000-0000-000001081f01', '00000000-0000-0000-0000-000001081a03', 'Change order #9 applied — Swap the vanity', now() - interval '1 minute');

-- The migration runs next, inside this transaction.
