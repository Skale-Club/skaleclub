-- Additive private storage. Existing estimates and estimate_views remain untouched.
CREATE TABLE IF NOT EXISTS public.estimate_analytics_revisions (
  id uuid PRIMARY KEY,
  estimate_id integer NOT NULL REFERENCES public.estimates(id) ON DELETE CASCADE,
  content_hash text NOT NULL,
  renderer_version text NOT NULL,
  snapshot jsonb NOT NULL,
  slides jsonb NOT NULL,
  gate_version integer NOT NULL DEFAULT 0 CHECK (gate_version >= 0),
  created_at timestamptz NOT NULL,
  last_granted_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS estimate_analytics_revision_content_uidx
  ON public.estimate_analytics_revisions(estimate_id, content_hash, renderer_version);
CREATE INDEX IF NOT EXISTS estimate_analytics_revision_granted_idx
  ON public.estimate_analytics_revisions(last_granted_at);

CREATE TABLE IF NOT EXISTS public.estimate_analytics_sessions (
  id uuid PRIMARY KEY,
  estimate_id integer NOT NULL REFERENCES public.estimates(id) ON DELETE CASCADE,
  revision_id uuid NOT NULL REFERENCES public.estimate_analytics_revisions(id) ON DELETE CASCADE,
  client_session_id uuid NOT NULL,
  browser_id uuid NOT NULL,
  language text NOT NULL CHECK (language IN ('en', 'pt-BR')),
  viewport_width smallint NOT NULL CHECK (viewport_width BETWEEN 1 AND 8192),
  viewport_height smallint NOT NULL CHECK (viewport_height BETWEEN 1 AND 8192),
  device text NOT NULL CHECK (device IN ('mobile', 'tablet', 'desktop')),
  started_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  opened_at timestamptz,
  last_event_at timestamptz NOT NULL,
  active_seconds integer NOT NULL DEFAULT 0 CHECK (active_seconds BETWEEN 0 AND 3600),
  heartbeat_offset_ms integer NOT NULL DEFAULT 0 CHECK (heartbeat_offset_ms BETWEEN 0 AND 3600000),
  dwell_offsets jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE UNIQUE INDEX IF NOT EXISTS estimate_analytics_session_mount_uidx
  ON public.estimate_analytics_sessions(estimate_id, client_session_id);
CREATE INDEX IF NOT EXISTS estimate_analytics_session_visit_idx
  ON public.estimate_analytics_sessions(estimate_id, opened_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS estimate_analytics_session_revision_idx
  ON public.estimate_analytics_sessions(revision_id);
CREATE INDEX IF NOT EXISTS estimate_analytics_session_retention_idx
  ON public.estimate_analytics_sessions(started_at);

CREATE TABLE IF NOT EXISTS public.estimate_analytics_events (
  session_id uuid NOT NULL REFERENCES public.estimate_analytics_sessions(id) ON DELETE CASCADE,
  event_id uuid NOT NULL,
  type text NOT NULL CHECK (type IN ('open','slide_enter','slide_leave','heartbeat','dwell','scroll_milestone','click','print')),
  received_at timestamptz NOT NULL,
  offset_ms integer NOT NULL CHECK (offset_ms BETWEEN 0 AND 3600000),
  slide_key text NOT NULL,
  language text NOT NULL CHECK (language IN ('en','pt-BR')),
  viewport_width smallint NOT NULL CHECK (viewport_width BETWEEN 1 AND 8192),
  viewport_height smallint NOT NULL CHECK (viewport_height BETWEEN 1 AND 8192),
  device text NOT NULL CHECK (device IN ('mobile','tablet','desktop')),
  seconds smallint CHECK (seconds BETWEEN 1 AND 60),
  target text CHECK (target IN ('body','price','reference','contact')),
  scroll_pct smallint CHECK (scroll_pct IN (25,50,75,100)),
  x_pct double precision CHECK (x_pct BETWEEN 0 AND 100),
  y_px double precision CHECK (y_px >= 0 AND y_px <= content_height),
  content_width integer CHECK (content_width BETWEEN 1 AND 8192),
  content_height integer CHECK (content_height BETWEEN 1 AND 200000),
  PRIMARY KEY (session_id, event_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS estimate_analytics_one_open_uidx
  ON public.estimate_analytics_events(session_id) WHERE type = 'open';
CREATE INDEX IF NOT EXISTS estimate_analytics_event_detail_idx
  ON public.estimate_analytics_events(session_id, type, slide_key);

-- No revision foreign key here so lifetime counts survive expiration of raw views.
CREATE TABLE IF NOT EXISTS public.estimate_analytics_daily (
  estimate_id integer NOT NULL REFERENCES public.estimates(id) ON DELETE CASCADE,
  revision_id uuid NOT NULL,
  day date NOT NULL,
  language text NOT NULL CHECK (language IN ('en','pt-BR')),
  device text NOT NULL CHECK (device IN ('mobile','tablet','desktop')),
  viewport_width smallint NOT NULL CHECK (viewport_width BETWEEN 1 AND 8192),
  viewport_height smallint NOT NULL CHECK (viewport_height BETWEEN 1 AND 8192),
  opens integer NOT NULL DEFAULT 0 CHECK (opens >= 0),
  active_seconds integer NOT NULL DEFAULT 0 CHECK (active_seconds >= 0),
  reference_clicks integer NOT NULL DEFAULT 0 CHECK (reference_clicks >= 0),
  price_dwell_seconds integer NOT NULL DEFAULT 0 CHECK (price_dwell_seconds >= 0),
  last_open_at timestamptz,
  PRIMARY KEY (estimate_id, day, revision_id, language, device, viewport_width, viewport_height)
);

DO $$
DECLARE
  tab text;
  browser_role text;
BEGIN
  FOREACH tab IN ARRAY ARRAY['estimate_analytics_revisions','estimate_analytics_sessions',
    'estimate_analytics_events','estimate_analytics_daily'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tab);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tab);
    FOREACH browser_role IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM %I', tab, browser_role);
      END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT ALL ON public.%I TO service_role', tab);
      EXECUTE format('DROP POLICY IF EXISTS service_role_all_access ON public.%I', tab);
      EXECUTE format('CREATE POLICY service_role_all_access ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', tab);
    END IF;
  END LOOP;
END $$;

-- Rotate all existing grants in the same transaction as an access-code change.
-- This remains active during a collection rollback and also covers older writers.
CREATE OR REPLACE FUNCTION public.revoke_estimate_analytics_grants()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  UPDATE public.estimate_analytics_revisions
    SET gate_version = gate_version + 1
    WHERE estimate_id = NEW.id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.revoke_estimate_analytics_grants() FROM PUBLIC;
DROP TRIGGER IF EXISTS estimate_analytics_gate_changed ON public.estimates;
CREATE TRIGGER estimate_analytics_gate_changed
  AFTER UPDATE OF access_code ON public.estimates
  FOR EACH ROW WHEN (OLD.access_code IS DISTINCT FROM NEW.access_code)
  EXECUTE FUNCTION public.revoke_estimate_analytics_grants();
