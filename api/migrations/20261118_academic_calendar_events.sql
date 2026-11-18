-- Admin-managed academic calendar and calendar contributions.
CREATE TABLE IF NOT EXISTS public.academic_calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  event_type text NOT NULL DEFAULT 'academic',
  semester text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  source text NOT NULL CHECK (source IN ('admin','user','portal')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at >= starts_at)
);
CREATE INDEX IF NOT EXISTS academic_calendar_events_starts_at_idx ON public.academic_calendar_events(starts_at);
ALTER TABLE public.academic_calendar_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated users can read calendar events" ON public.academic_calendar_events;
CREATE POLICY "Authenticated users can read calendar events" ON public.academic_calendar_events
  FOR SELECT TO authenticated USING (true);
-- Writes are intentionally server-side only; no client INSERT/UPDATE/DELETE policy.
