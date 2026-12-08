-- Add receipt identifiers and prevent a provider Transaction ID from being claimed twice.
-- Existing payment submissions remain unchanged; receipt numbers are assigned to new rows.

ALTER TABLE public.payment_submissions
  ADD COLUMN receipt_no text;

CREATE SEQUENCE private.payment_receipt_seq;

CREATE OR REPLACE FUNCTION private.assign_payment_receipt_no()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.receipt_no IS NULL OR btrim(NEW.receipt_no) = '' THEN
    NEW.receipt_no :=
      'FFV-' ||
      to_char(timezone('Asia/Dhaka', now()), 'YYYYMM') ||
      '-' ||
      lpad(nextval('private.payment_receipt_seq'::regclass)::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER assign_payment_receipt_no
BEFORE INSERT ON public.payment_submissions
FOR EACH ROW
EXECUTE FUNCTION private.assign_payment_receipt_no();

CREATE UNIQUE INDEX payment_submissions_receipt_no_uidx
  ON public.payment_submissions(receipt_no)
  WHERE receipt_no IS NOT NULL;

CREATE UNIQUE INDEX payment_submissions_reference_method_uidx
  ON public.payment_submissions(payment_method, lower(btrim(reference_no)))
  WHERE reference_no IS NOT NULL
    AND btrim(reference_no) <> ''
    AND payment_method IN ('bkash','nagad');
