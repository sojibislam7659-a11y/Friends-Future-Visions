-- Normalize Bengali and Arabic-Indic digits in payment transaction references.
-- This runs in the database so duplicate protection is consistent even if a client
-- submits localized numerals or bypasses the browser-side normalization.
create or replace function private.normalize_payment_reference_digits()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if new.reference_no is not null then
    new.reference_no := translate(
      btrim(new.reference_no),
      '০১২৩৪৫৬৭৮৯٠١٢٣٤٥٦٧٨٩',
      '01234567890123456789'
    );
  end if;
  return new;
end;
$$;

revoke all on function private.normalize_payment_reference_digits() from public, anon, authenticated;

drop trigger if exists normalize_payment_reference_digits on public.payment_submissions;
create trigger normalize_payment_reference_digits
before insert or update of reference_no
on public.payment_submissions
for each row
execute function private.normalize_payment_reference_digits();
