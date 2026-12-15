ALTER TABLE customer_addresses ADD COLUMN address text, ADD COLUMN owner_mode text, ADD COLUMN owner_confirmed_by uuid,
  ADD COLUMN updated_at timestamptz, ADD COLUMN customer_id uuid, ADD COLUMN parcel_id text, ADD COLUMN parcel_source text, ADD COLUMN note text;
ALTER TABLE jobs_ledger ADD COLUMN lien_contract_ended_on date, ADD COLUMN lien_contract_ended_how text,
  ADD COLUMN lien_retainage_held numeric, ADD COLUMN lien_payment_bond text;
ALTER TABLE job_property_owners ADD COLUMN owner_mode text, ADD COLUMN owner_name text, ADD COLUMN company_name text, ADD COLUMN owner_phone text;
ALTER TABLE job_lien_desk_items ADD COLUMN printed_at timestamptz, ADD COLUMN signed_at timestamptz, ADD COLUMN approved_at timestamptz,
  ADD COLUMN sent_at timestamptz, ADD COLUMN sent_filing_id uuid, ADD COLUMN fields jsonb;
ALTER TABLE job_lien_filings ADD COLUMN by_hand boolean DEFAULT false, ADD COLUMN applied_from uuid, ADD COLUMN fields jsonb, ADD COLUMN sends jsonb;
CREATE FUNCTION lien_retainage_deadline(date) RETURNS date LANGUAGE sql AS $$ SELECT $1 + 30 $$;
CREATE FUNCTION is_master_or_dev() RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT FROM users WHERE id=auth.uid() AND role IN ('master_technician','dev')) $$;
CREATE OR REPLACE FUNCTION is_assistant() RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT FROM users WHERE id=auth.uid() AND role IN ('assistant','controller')) $$;
CREATE FUNCTION is_read_only() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION is_digital_twin() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION caller_is_archived() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION apply_read_only_write_blocks() RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
CREATE FUNCTION apply_read_only_stmt_blocks() RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
CREATE FUNCTION apply_digital_twin_write_blocks() RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
CREATE FUNCTION apply_archived_read_blocks() RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
-- Legacy records precede the triggers.
INSERT INTO customer_addresses(id,address,parcel_id,owner_company,owner_mailing_address,owner_confirmed_by,owner_confirmed_at,updated_at)
VALUES ('00000000-0000-0000-0000-000000000011','ZZ Test Site','P1','Birch','Box 1','00000000-0000-0000-0000-000000000001','2026-01-01','2026-01-01'),
('00000000-0000-0000-0000-000000000012','ZZ Test Site','P2','Cedar','Box 2','00000000-0000-0000-0000-000000000001','2026-01-01','2026-02-01');
INSERT INTO jobs_ledger(id,customer_address_id,job_address) SELECT id,id,address FROM customer_addresses;
INSERT INTO jobs_ledger(id,customer_address_id,job_address)
  SELECT '00000000-0000-0000-0000-000000000013',id,address FROM customer_addresses WHERE parcel_id='P1';
INSERT INTO job_lien_desk_items(job_id,kind,status,printed_at,signed_at)
  VALUES ('00000000-0000-0000-0000-000000000013','notice_53_056','approved','2026-01-02','2026-01-02');
