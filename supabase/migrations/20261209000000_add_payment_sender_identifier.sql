-- Add sender identification to manual personal-account payment claims.
-- Existing submissions remain readable; new member submissions must provide one identifier.

ALTER TABLE public.payment_submissions
  ADD COLUMN sender_identifier text;

ALTER TABLE public.payment_submissions
  ADD CONSTRAINT payment_submissions_sender_identifier_format_check
  CHECK (
    sender_identifier IS NULL
    OR sender_identifier ~ '^(?:[+]?88)?01[3-9][0-9]{8}$'
    OR sender_identifier ~ '^(?:[+]?88)?01[3-9][0-9]{8}$'
  );

DROP POLICY IF EXISTS "Payments: members submit own pending"
  ON public.payment_submissions;

CREATE POLICY "Payments: members submit own pending"
  ON public.payment_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    submitted_by = (SELECT auth.uid())
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND amount > 0
    AND payment_date <= ((now() AT TIME ZONE 'Asia/Dhaka'))::date
    AND payment_method = ANY (ARRAY['bkash'::text, 'nagad'::text])
    AND char_length(trim(reference_no)) BETWEEN 1 AND 100
    AND sender_identifier IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.members m
      WHERE m.id = payment_submissions.member_id
        AND m.auth_user_id = (SELECT auth.uid())
        AND m.status = 'active'
    )
  );
