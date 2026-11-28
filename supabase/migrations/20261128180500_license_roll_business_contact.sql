SET lock_timeout = '3s';

-- State roll, a way to reach a responsible master (punch list #411; to-dos/state-roll-contacts/). The board's
-- responsible master file lists, beside the company a master answers for, that company's address and phone on about
-- half its rows. The pull has read those columns since its first day and dropped them. The owner asked on 2026-11-28
-- for a way to reach the people on the roll, and a pilot of ten the same day found every phone and every address it
-- found in these columns or on a permit we already hold. So they are kept from here on.
--
--   license_roll.business_address   ADDR1 to ADDR3 as the state writes them, joined with ', '. Empty when the file
--                                   gives none, and on every row that is not a responsible master's.
--   license_roll.business_city      CITY.
--   license_roll.business_state     STATE, two letters.
--   license_roll.business_phone     PHONE: ten digits when the state wrote a plain US number, else its own text.
--
-- The ZIP of that address is the row's zip, which a responsible master's row has always carried.
--
-- These are what the board publishes for the company. For a one-person shop the address on file may be a home, so a
-- screen says where it came from and does not call it checked. Nothing here is a person's home address, home phone
-- or email as the state holds them: those are closed by Tex. Gov't Code § 552.11765 and are in no file.
--
-- Nothing fills the columns until license-roll-pull maps them, which ships after this file is pushed. The pull
-- writes with the service key, as it writes every other column. Who reads is unchanged: the Hiring switch, through
-- user_can_read_license_roll(). Leave off deletes the row, and these go with it.
--
-- One statement, so one short lock. A constant default adds no table rewrite. Additive and idempotent.

ALTER TABLE public.license_roll
  ADD COLUMN IF NOT EXISTS business_address text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS business_city text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS business_state text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS business_phone text NOT NULL DEFAULT '';

COMMENT ON COLUMN public.license_roll.business_address IS
  'A responsible master plumber: the street lines the board''s file lists for the company (ADDR1 to ADDR3, joined with a comma). Empty when the file gives none. For a one-person shop it may be a home, so it is shown as the state''s and never as checked.';
COMMENT ON COLUMN public.license_roll.business_city IS
  'A responsible master plumber: the city of the address the board''s file lists for the company. Its ZIP is the row''s zip.';
COMMENT ON COLUMN public.license_roll.business_state IS
  'A responsible master plumber: the state of the address the board''s file lists for the company, two letters.';
COMMENT ON COLUMN public.license_roll.business_phone IS
  'A responsible master plumber: the phone the board''s file lists for the company, as ten digits when the state wrote a plain US number, else as the state wrote it. Empty when the file gives none.';

COMMENT ON TABLE public.license_roll IS
  'State roll (punch list #411): one row a state license as the state''s file has it today, kept for the counties in license_roll_counties or because the number is one of our own (ours). Name, number, class, status, dates, ZIP, county and endorsements. A responsible master plumber''s row also carries the company and, where the board''s file lists them, that company''s address and phone. No home address, home phone or email, which the state does not give. Written by license-roll-pull with the service key only.';
