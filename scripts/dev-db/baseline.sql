--
-- PostgreSQL database dump
--


-- Dumped from database version 17.6
-- Dumped by pg_dump version 17.12

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: lead_classificacao; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.lead_classificacao AS ENUM (
    'QUENTE',
    'MORNO',
    'FRIO',
    'DESQUALIFICADO'
);


--
-- Name: lead_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.lead_status AS ENUM (
    'novo',
    'contatado',
    'qualificado',
    'convertido',
    'descartado'
);


--
-- Name: organization_member_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.organization_member_role AS ENUM (
    'member',
    'admin'
);


--
-- Name: prospecting_candidate_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.prospecting_candidate_status AS ENUM (
    'discovered',
    'shortlisted',
    'scheduled',
    'visited',
    'discarded'
);


--
-- Name: prospecting_job_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.prospecting_job_status AS ENUM (
    'draft',
    'queued',
    'running',
    'completed',
    'failed',
    'cancelled'
);


--
-- Name: prospecting_route_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.prospecting_route_status AS ENUM (
    'draft',
    'published',
    'in_progress',
    'completed',
    'cancelled'
);


--
-- Name: prospecting_run_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.prospecting_run_status AS ENUM (
    'queued',
    'starting',
    'running',
    'completed',
    'failed',
    'cancelled'
);


--
-- Name: prospecting_stop_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.prospecting_stop_status AS ENUM (
    'planned',
    'en_route',
    'checked_in',
    'completed',
    'skipped',
    'rescheduled'
);


--
-- Name: sales_consignment_movement_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_consignment_movement_type AS ENUM (
    'deposit',
    'settlement',
    'return',
    'adjustment'
);


--
-- Name: sales_consignment_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_consignment_status AS ENUM (
    'active',
    'closed'
);


--
-- Name: sales_lead_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_lead_status AS ENUM (
    'prospect',
    'lead',
    'active',
    'inactive',
    'customer'
);


--
-- Name: sales_opportunity_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_opportunity_status AS ENUM (
    'open',
    'won',
    'lost',
    'archived'
);


--
-- Name: sales_payment_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_payment_status AS ENUM (
    'unpaid',
    'partial',
    'paid'
);


--
-- Name: sales_product_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_product_kind AS ENUM (
    'digital',
    'physical'
);


--
-- Name: sales_rep_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_rep_role AS ENUM (
    'rep',
    'manager',
    'admin'
);


--
-- Name: sales_sale_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_sale_kind AS ENUM (
    'direct',
    'consignment_settlement'
);


--
-- Name: sales_sale_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_sale_status AS ENUM (
    'completed',
    'cancelled'
);


--
-- Name: sales_sync_direction; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_sync_direction AS ENUM (
    'outbound',
    'inbound'
);


--
-- Name: sales_sync_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_sync_status AS ENUM (
    'pending',
    'synced',
    'failed',
    'needs_review'
);


--
-- Name: sales_task_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_task_status AS ENUM (
    'pending',
    'in_progress',
    'completed',
    'cancelled'
);


--
-- Name: sales_visit_action_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_visit_action_status AS ENUM (
    'proposed',
    'applied',
    'dismissed',
    'failed'
);


--
-- Name: sales_visit_action_type; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_visit_action_type AS ENUM (
    'deposit',
    'settlement',
    'sale',
    'follow_up'
);


--
-- Name: sales_visit_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_visit_status AS ENUM (
    'planned',
    'in_progress',
    'completed',
    'cancelled',
    'invalid',
    'no_answer',
    'came_back_later',
    'not_interested',
    'follow_up',
    'sale_made'
);


--
-- Name: sales_visit_validation_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.sales_visit_validation_status AS ENUM (
    'valid',
    'outside_geofence',
    'gps_unavailable',
    'manual_override'
);


--
-- Name: tenant_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.tenant_status AS ENUM (
    'draft',
    'live',
    'suspended',
    'deleted'
);


--
-- Name: user_tenant_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.user_tenant_role AS ENUM (
    'owner',
    'editor',
    'viewer'
);


--
-- Name: auto_enable_rls_on_public_tables(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.auto_enable_rls_on_public_tables() RETURNS event_trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  obj record;
BEGIN
  FOR obj IN
    SELECT object_identity
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag = 'CREATE TABLE'
      AND schema_name = 'public'
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', obj.object_identity);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %s', 'service_role_all_access', obj.object_identity);
    EXECUTE format(
      'CREATE POLICY %I ON %s FOR ALL TO service_role USING (true) WITH CHECK (true)',
      'service_role_all_access', obj.object_identity
    );
  END LOOP;
END;
$$;


--
-- Name: customer_order_append_only(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.customer_order_append_only() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN RAISE EXCEPTION 'customer_order_history_immutable'; END $$;


--
-- Name: customer_order_ready_task(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.customer_order_ready_task() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE header customer_orders%ROWTYPE; ready boolean;
BEGIN
 SELECT o.* INTO header FROM customer_orders o JOIN customer_order_lines l ON l.order_id=o.id WHERE l.id=NEW.line_id;
 SELECT EXISTS(SELECT 1 FROM customer_order_pieces p JOIN customer_order_lines l ON l.id=p.line_id WHERE l.order_id=header.id AND p.state='allocated') INTO ready;
 IF ready AND header.status='open' THEN
  INSERT INTO sales_tasks(organization_id,lead_id,rep_id,type,priority,source,title,description,due_at,customer_order_id)
  VALUES(header.organization_id,header.lead_id,header.rep_id,'follow_up','medium','automation','Deliver customer order',
    (SELECT name FROM sales_leads WHERE id=header.lead_id),now(),header.id)
  ON CONFLICT(customer_order_id) WHERE customer_order_id IS NOT NULL DO UPDATE SET
    status='pending',rep_id=EXCLUDED.rep_id,completed_at=NULL,cancelled_at=NULL,updated_at=now();
 ELSE
  UPDATE sales_tasks SET status='completed',completed_at=now(),updated_at=now() WHERE customer_order_id=header.id AND status IN ('pending','in_progress');
 END IF;
 RETURN NEW;
END $$;


--
-- Name: protect_contract_event(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.protect_contract_event() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  RAISE EXCEPTION 'Contract events are append-only';
END $$;


--
-- Name: protect_contract_record(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.protect_contract_record() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Contract records cannot be deleted'; END IF;
  IF OLD.status <> 'draft' THEN
    IF ROW(NEW.title, NEW.body, NEW.company_name, NEW.company_email, NEW.signer_name,
      NEW.signer_email, NEW.language, NEW.expires_in_days, NEW.version, NEW.created_by,
      NEW.created_at, NEW.sent_at, NEW.expires_at, NEW.snapshot, NEW.document_hash)
      IS DISTINCT FROM
      ROW(OLD.title, OLD.body, OLD.company_name, OLD.company_email, OLD.signer_name,
      OLD.signer_email, OLD.language, OLD.expires_in_days, OLD.version, OLD.created_by,
      OLD.created_at, OLD.sent_at, OLD.expires_at, OLD.snapshot, OLD.document_hash)
      THEN RAISE EXCEPTION 'Issued contract content is immutable'; END IF;
    IF OLD.status IN ('signed', 'voided') AND
      ROW(NEW.status, NEW.receipt, NEW.signed_at) IS DISTINCT FROM ROW(OLD.status, OLD.receipt, OLD.signed_at)
      THEN RAISE EXCEPTION 'Final contract records are immutable'; END IF;
    IF OLD.status = 'sent' AND NEW.status NOT IN ('sent', 'signed', 'voided')
      THEN RAISE EXCEPTION 'Invalid contract transition'; END IF;
  END IF;
  RETURN NEW;
END $$;


--
-- Name: protect_customer_order_piece(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.protect_customer_order_piece() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE target customer_order_lines%ROWTYPE; owner_order customer_orders%ROWTYPE; production_line uuid; design_lead integer;
BEGIN
 SELECT o.lead_id INTO design_lead FROM tag_batches b JOIN print_jobs j ON j.id=b.print_job_id
  JOIN print_models m ON m.id=j.model_id JOIN customer_order_lines l ON l.id=m.customer_order_line_id
  JOIN customer_orders o ON o.id=l.order_id WHERE b.id=OLD.batch_id;
 IF design_lead IS NOT NULL AND (
    (NEW.lead_id IS NOT NULL AND NEW.lead_id<>design_lead) OR
    (NEW.stock_status='sold' AND NEW.lead_id IS DISTINCT FROM design_lead) OR
    (NEW.status='active' AND NEW.lead_id IS DISTINCT FROM design_lead) OR
    NEW.batch_id IS DISTINCT FROM OLD.batch_id) THEN
  RAISE EXCEPTION 'order_piece_design' USING ERRCODE='P0001';
 END IF;
 IF OLD.customer_order_line_id IS NOT NULL AND NEW.customer_order_line_id IS NOT NULL THEN
  SELECT * INTO target FROM customer_order_lines WHERE id=OLD.customer_order_line_id;
  SELECT * INTO owner_order FROM customer_orders WHERE id=target.order_id;
  IF NEW.customer_order_line_id IS DISTINCT FROM OLD.customer_order_line_id OR
     NEW.lead_id IS DISTINCT FROM OLD.lead_id OR NEW.destination_url IS DISTINCT FROM OLD.destination_url OR
     NEW.destination_type IS DISTINCT FROM OLD.destination_type OR NEW.status IS DISTINCT FROM OLD.status OR
     NEW.product_type IS DISTINCT FROM OLD.product_type OR NEW.face IS DISTINCT FROM OLD.face OR
     NEW.sales_product_id IS DISTINCT FROM OLD.sales_product_id OR NEW.stock_status IN ('sold','lost','internal_use','retired') OR
     NEW.batch_id IS DISTINCT FROM OLD.batch_id OR
     (NEW.rep_id IS DISTINCT FROM OLD.rep_id AND NEW.rep_id IS DISTINCT FROM owner_order.rep_id) OR
     NEW.organization_id NOT IN (owner_order.organization_id,target.producer_organization_id) THEN
   RAISE EXCEPTION 'order_piece_allocated' USING ERRCODE='P0001';
  END IF;
  IF NEW.stock_status='damaged' THEN
   UPDATE customer_order_pieces SET state='damaged',updated_at=now() WHERE tag_id=NEW.id AND state='allocated';
   NEW.customer_order_line_id=NULL;
  END IF;
 END IF;
 IF OLD.stock_status='pending' AND NEW.stock_status='available' THEN
  SELECT r.customer_order_line_id INTO production_line FROM tag_batches b JOIN print_jobs j ON j.id=b.print_job_id
   JOIN print_requests r ON r.id=j.request_id WHERE b.id=NEW.batch_id;
  IF production_line IS NOT NULL THEN
   SELECT * INTO target FROM customer_order_lines WHERE id=production_line FOR UPDATE;
   SELECT * INTO owner_order FROM customer_orders WHERE id=target.order_id;
   IF owner_order.status='open' AND
      (SELECT count(*) FROM customer_order_pieces WHERE line_id=production_line AND state IN ('allocated','delivered')) < target.quantity-target.cancelled_quantity THEN
    NEW.customer_order_line_id=production_line;
   END IF;
  END IF;
 END IF;
 IF NEW.customer_order_line_id IS NOT NULL AND NEW.stock_status='available' THEN
  INSERT INTO customer_order_pieces(line_id,tag_id) VALUES(NEW.customer_order_line_id,NEW.id)
   ON CONFLICT(tag_id) WHERE state='allocated' DO NOTHING;
 END IF;
 RETURN NEW;
END $$;


--
-- Name: tag_destination_history_immutable(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tag_destination_history_immutable() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  RAISE EXCEPTION 'tag_destination_history rows are immutable';
END;
$$;


--
-- Name: tag_journey_entries_append_only(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tag_journey_entries_append_only() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.kind IS DISTINCT FROM OLD.kind
    OR NEW.action IS DISTINCT FROM OLD.action
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.content IS DISTINCT FROM OLD.content
    OR NEW.before_value IS DISTINCT FROM OLD.before_value
    OR NEW.after_value IS DISTINCT FROM OLD.after_value
    OR NEW.source IS DISTINCT FROM OLD.source
    OR NEW.actor IS DISTINCT FROM OLD.actor
    OR NEW.actor_user_id IS DISTINCT FROM OLD.actor_user_id
    OR NEW.metadata IS DISTINCT FROM OLD.metadata
    OR NEW.occurred_at IS DISTINCT FROM OLD.occurred_at
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'tag_journey_entries are append-only: only status may change';
  END IF;
  RETURN NEW;
END;
$$;


--
-- Name: tag_stock_movements_immutable(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tag_stock_movements_immutable() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  RAISE EXCEPTION 'tag_stock_movements rows are immutable';
END;
$$;


--
-- Name: xpot_company_organization_id(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.xpot_company_organization_id() RETURNS integer
    LANGUAGE sql STABLE
    AS $$ SELECT "id" FROM "organizations" WHERE "slug" = 'xpot-company' $$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: _xpot_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public._xpot_migrations (
    name text NOT NULL,
    applied_at timestamp without time zone DEFAULT now()
);


--
-- Name: ai_generation_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_generation_logs (
    id integer NOT NULL,
    step text NOT NULL,
    provider text NOT NULL,
    model text NOT NULL,
    prompt text,
    input_tokens integer,
    output_tokens integer,
    cost_usd numeric(10,4),
    status text NOT NULL,
    error text,
    duration_ms integer,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT ai_generation_logs_status_check CHECK ((status = ANY (ARRAY['success'::text, 'failure'::text, 'skipped'::text])))
);


--
-- Name: ai_generation_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.ai_generation_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ai_generation_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.ai_generation_logs_id_seq OWNED BY public.ai_generation_logs.id;


--
-- Name: analytics_event_hits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.analytics_event_hits (
    id integer NOT NULL,
    event_name text NOT NULL,
    channels jsonb DEFAULT '{}'::jsonb,
    page_path text,
    session_id text,
    visitor_id text,
    created_at timestamp without time zone DEFAULT now(),
    tenant_id integer NOT NULL
);

ALTER TABLE ONLY public.analytics_event_hits FORCE ROW LEVEL SECURITY;


--
-- Name: analytics_event_hits_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.analytics_event_hits_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: analytics_event_hits_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.analytics_event_hits_id_seq OWNED BY public.analytics_event_hits.id;


--
-- Name: api_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.api_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    token_hash text NOT NULL,
    token_prefix text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone,
    rotated_at timestamp with time zone,
    expires_at timestamp with time zone
);


--
-- Name: app_branding; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_branding (
    id integer DEFAULT 1 NOT NULL,
    favicon_url text,
    favicon_content_type text,
    app_name text DEFAULT 'Xpot'::text,
    short_name text DEFAULT 'Xpot'::text,
    theme_color text DEFAULT '#09090b'::text,
    background_color text DEFAULT '#0a0f1e'::text,
    updated_at timestamp without time zone DEFAULT now(),
    logo_url text,
    logo_content_type text,
    CONSTRAINT app_branding_singleton CHECK ((id = 1))
);


--
-- Name: attribution_conversions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.attribution_conversions (
    id integer NOT NULL,
    visitor_id integer,
    lead_id integer,
    conversion_type text NOT NULL,
    ft_source text,
    ft_medium text,
    ft_campaign text,
    ft_landing_page text,
    lt_source text,
    lt_medium text,
    lt_campaign text,
    lt_landing_page text,
    page_path text,
    converted_at timestamp without time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.attribution_conversions FORCE ROW LEVEL SECURITY;


--
-- Name: attribution_conversions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.attribution_conversions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: attribution_conversions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.attribution_conversions_id_seq OWNED BY public.attribution_conversions.id;


--
-- Name: auth_access_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auth_access_requests (
    id integer NOT NULL,
    user_id text NOT NULL,
    email text,
    work_city text,
    work_region text,
    occupation text,
    availability text,
    has_vehicle boolean,
    languages text[] DEFAULT '{}'::text[],
    other_languages text,
    sales_experience text,
    field_sales_readiness text,
    kit_investment_acknowledged boolean DEFAULT false,
    active_seller_acknowledged boolean DEFAULT false,
    message text,
    status text DEFAULT 'draft'::text NOT NULL,
    draft_step integer DEFAULT 0 NOT NULL,
    last_activity_at timestamp without time zone DEFAULT now() NOT NULL,
    abandoned_notified_at timestamp without time zone,
    submitted_at timestamp without time zone,
    reviewed_at timestamp without time zone,
    reviewed_by_user_id text,
    CONSTRAINT auth_access_requests_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'pending'::text, 'approved'::text, 'declined'::text])))
);


--
-- Name: auth_access_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.auth_access_requests_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: auth_access_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.auth_access_requests_id_seq OWNED BY public.auth_access_requests.id;


--
-- Name: auth_google_identities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auth_google_identities (
    project_id text NOT NULL,
    subject text NOT NULL,
    user_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    provider text,
    email text
);


--
-- Name: auth_phone_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auth_phone_codes (
    id integer NOT NULL,
    phone text NOT NULL,
    code_hash text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    ip text,
    expires_at timestamp without time zone NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: auth_phone_codes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.auth_phone_codes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: auth_phone_codes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.auth_phone_codes_id_seq OWNED BY public.auth_phone_codes.id;


--
-- Name: blog_generation_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.blog_generation_jobs (
    id integer NOT NULL,
    status text NOT NULL,
    reason text,
    post_id integer,
    started_at timestamp without time zone DEFAULT now() NOT NULL,
    completed_at timestamp without time zone,
    error text,
    durations_ms jsonb,
    error_message text,
    trigger text,
    source text,
    rss_item_id integer,
    pillar_id text,
    CONSTRAINT blog_generation_jobs_source_check CHECK (((source IS NULL) OR (source = ANY (ARRAY['pillar'::text, 'rss'::text, 'manual'::text])))),
    CONSTRAINT blog_generation_jobs_trigger_check CHECK (((trigger IS NULL) OR (trigger = ANY (ARRAY['cron'::text, 'manual'::text, 'telegram'::text]))))
);


--
-- Name: blog_generation_jobs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.blog_generation_jobs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: blog_generation_jobs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.blog_generation_jobs_id_seq OWNED BY public.blog_generation_jobs.id;


--
-- Name: blog_post_feedback; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.blog_post_feedback (
    id integer NOT NULL,
    post_id integer,
    post_title text NOT NULL,
    rss_item_title text,
    signal text,
    reason text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    verdict text,
    source_title text,
    post_excerpt text,
    decided_by text DEFAULT 'admin'::text NOT NULL,
    CONSTRAINT blog_post_feedback_decided_by_check CHECK ((decided_by = ANY (ARRAY['admin'::text, 'telegram'::text]))),
    CONSTRAINT blog_post_feedback_signal_check CHECK ((signal = ANY (ARRAY['positive'::text, 'negative'::text]))),
    CONSTRAINT blog_post_feedback_verdict_check CHECK (((verdict IS NULL) OR (verdict = ANY (ARRAY['approved'::text, 'rejected'::text]))))
);


--
-- Name: blog_post_feedback_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.blog_post_feedback_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: blog_post_feedback_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.blog_post_feedback_id_seq OWNED BY public.blog_post_feedback.id;


--
-- Name: blog_posts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.blog_posts (
    id integer NOT NULL,
    title text NOT NULL,
    slug text NOT NULL,
    content text NOT NULL,
    excerpt text,
    meta_description text,
    focus_keyword text,
    tags text,
    feature_image_url text,
    status text DEFAULT 'draft'::text NOT NULL,
    author_name text DEFAULT 'Admin'::text,
    published_at timestamp with time zone,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    tenant_id integer NOT NULL
);

ALTER TABLE ONLY public.blog_posts FORCE ROW LEVEL SECURITY;


--
-- Name: blog_posts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.blog_posts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: blog_posts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.blog_posts_id_seq OWNED BY public.blog_posts.id;


--
-- Name: blog_rss_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.blog_rss_items (
    id integer NOT NULL,
    source_id integer NOT NULL,
    guid text NOT NULL,
    url text NOT NULL,
    title text NOT NULL,
    summary text,
    published_at timestamp without time zone,
    status text DEFAULT 'pending'::text NOT NULL,
    used_at timestamp without time zone,
    used_post_id integer,
    skip_reason text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT blog_rss_items_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'used'::text, 'skipped'::text])))
);


--
-- Name: blog_rss_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.blog_rss_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: blog_rss_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.blog_rss_items_id_seq OWNED BY public.blog_rss_items.id;


--
-- Name: blog_rss_sources; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.blog_rss_sources (
    id integer NOT NULL,
    name text NOT NULL,
    url text NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    last_fetched_at timestamp without time zone,
    last_fetched_status text,
    error_message text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: blog_rss_sources_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.blog_rss_sources_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: blog_rss_sources_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.blog_rss_sources_id_seq OWNED BY public.blog_rss_sources.id;


--
-- Name: blog_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.blog_settings (
    id integer NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    posts_per_day integer DEFAULT 0 NOT NULL,
    seo_keywords text DEFAULT ''::text NOT NULL,
    enable_trend_analysis boolean DEFAULT false NOT NULL,
    prompt_style text DEFAULT ''::text NOT NULL,
    last_run_at timestamp without time zone,
    lock_acquired_at timestamp without time zone,
    updated_at timestamp without time zone DEFAULT now(),
    system_prompt text DEFAULT ''::text NOT NULL,
    auto_approve boolean DEFAULT false NOT NULL,
    openrouter_text_model text DEFAULT ''::text NOT NULL,
    openrouter_image_model text DEFAULT ''::text NOT NULL,
    auto_publish boolean DEFAULT false NOT NULL,
    text_model text DEFAULT ''::text NOT NULL,
    image_model text DEFAULT ''::text NOT NULL,
    rss_enabled boolean DEFAULT true NOT NULL,
    posting_hour integer,
    timezone text DEFAULT 'America/Sao_Paulo'::text NOT NULL,
    CONSTRAINT blog_settings_posting_hour_range CHECK (((posting_hour IS NULL) OR ((posting_hour >= 0) AND (posting_hour <= 23))))
);


--
-- Name: blog_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.blog_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: blog_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.blog_settings_id_seq OWNED BY public.blog_settings.id;


--
-- Name: boards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.boards (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    title text NOT NULL,
    kind text DEFAULT 'mindmap'::text NOT NULL,
    document jsonb DEFAULT '{"edges": [], "nodes": [], "theme": {"palette": "brand", "background": "dots"}, "strokes": [], "schemaVersion": 1}'::jsonb NOT NULL,
    thumbnail_url text,
    visibility text DEFAULT 'private'::text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: bookings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bookings (
    id integer NOT NULL,
    customer_name text NOT NULL,
    phone text,
    email text,
    status text DEFAULT 'pending'::text NOT NULL,
    review_request_scheduled_at timestamp without time zone,
    review_request_sent_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now(),
    tenant_id integer NOT NULL
);

ALTER TABLE ONLY public.bookings FORCE ROW LEVEL SECURITY;


--
-- Name: bookings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.bookings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: bookings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.bookings_id_seq OWNED BY public.bookings.id;


--
-- Name: bootstrap_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bootstrap_tasks (
    name text NOT NULL,
    completed_at timestamp with time zone,
    last_error text,
    notes text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: brand_guidelines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.brand_guidelines (
    id integer NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: brand_guidelines_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.brand_guidelines_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: brand_guidelines_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.brand_guidelines_id_seq OWNED BY public.brand_guidelines.id;


--
-- Name: chat_integrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_integrations (
    id integer NOT NULL,
    provider text DEFAULT 'openai'::text NOT NULL,
    enabled boolean DEFAULT false,
    model text DEFAULT 'gpt-4o-mini'::text,
    api_key text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    tenant_id integer NOT NULL,
    presentation_model text
);

ALTER TABLE ONLY public.chat_integrations FORCE ROW LEVEL SECURITY;


--
-- Name: chat_integrations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.chat_integrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: chat_integrations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.chat_integrations_id_seq OWNED BY public.chat_integrations.id;


--
-- Name: chat_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_settings (
    id integer NOT NULL,
    enabled boolean DEFAULT false,
    agent_name text DEFAULT 'Company Assistant'::text,
    agent_avatar_url text DEFAULT ''::text,
    system_prompt text DEFAULT 'You are our helpful chat assistant. Provide concise, friendly answers. Use the provided tools to fetch services and details. Do not guess prices; always use tool data when relevant.'::text,
    welcome_message text DEFAULT 'Hi! How can I help you today?'::text,
    avg_response_time text DEFAULT ''::text,
    calendar_provider text DEFAULT 'gohighlevel'::text,
    calendar_id text DEFAULT ''::text,
    calendar_staff jsonb DEFAULT '[]'::jsonb,
    language_selector_enabled boolean DEFAULT false,
    default_language text DEFAULT 'en'::text,
    low_performance_sms_enabled boolean DEFAULT false,
    low_performance_threshold_seconds integer DEFAULT 300,
    intake_objectives jsonb DEFAULT '[]'::jsonb,
    excluded_url_rules jsonb DEFAULT '[]'::jsonb,
    use_faqs boolean DEFAULT true,
    updated_at timestamp without time zone DEFAULT now(),
    active_ai_provider text DEFAULT 'openai'::text,
    form_slug text,
    tenant_id integer NOT NULL
);

ALTER TABLE ONLY public.chat_settings FORCE ROW LEVEL SECURITY;


--
-- Name: chat_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.chat_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: chat_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.chat_settings_id_seq OWNED BY public.chat_settings.id;


--
-- Name: company_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.company_settings (
    id integer NOT NULL,
    company_name text DEFAULT 'Company Name'::text,
    company_email text DEFAULT 'contact@company.com'::text,
    company_phone text DEFAULT ''::text,
    company_address text DEFAULT ''::text,
    working_hours_start text DEFAULT '08:00'::text,
    working_hours_end text DEFAULT '18:00'::text,
    logo_main text DEFAULT ''::text,
    logo_dark text DEFAULT ''::text,
    logo_icon text DEFAULT ''::text,
    sections_order text[],
    social_links jsonb DEFAULT '[]'::jsonb,
    map_embed_url text DEFAULT 'https://www.google.com/maps/embed?pb=!1m14!1m12!1m3!1d259505.12434421625!2d-71.37915684523166!3d42.296281796774615!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!5e0!3m2!1sen!2sus!4v1767905922570!5m2!1sen!2sus'::text,
    hero_title text DEFAULT 'Your 5-Star Marketing Company'::text,
    hero_subtitle text DEFAULT 'Book your marketing service today and watch your business grow'::text,
    hero_image_url text DEFAULT ''::text,
    about_image_url text DEFAULT ''::text,
    cta_text text DEFAULT 'Book Now'::text,
    time_format text DEFAULT '12h'::text,
    business_hours jsonb,
    seo_title text DEFAULT 'Company Name - Professional Services'::text,
    seo_description text DEFAULT 'Professional marketing services for homes and businesses.'::text,
    og_image text DEFAULT ''::text,
    seo_keywords text DEFAULT ''::text,
    seo_author text DEFAULT ''::text,
    seo_canonical_url text DEFAULT ''::text,
    seo_robots_tag text DEFAULT 'index, follow'::text,
    og_type text DEFAULT 'website'::text,
    og_site_name text DEFAULT ''::text,
    twitter_card text DEFAULT 'summary_large_image'::text,
    twitter_site text DEFAULT ''::text,
    twitter_creator text DEFAULT ''::text,
    schema_local_business jsonb DEFAULT '{}'::jsonb,
    gtm_container_id text DEFAULT ''::text,
    ga4_measurement_id text DEFAULT ''::text,
    facebook_pixel_id text DEFAULT ''::text,
    gtm_enabled boolean DEFAULT false,
    ga4_enabled boolean DEFAULT false,
    facebook_pixel_enabled boolean DEFAULT false,
    homepage_content jsonb DEFAULT '{}'::jsonb,
    links_page_config jsonb DEFAULT '{"links": [], "title": "Skale Club", "avatarUrl": "/attached_assets/ghl-logo.webp", "description": "Data-Driven Marketing & Scalable Growth Solutions", "socialLinks": []}'::jsonb,
    page_slugs jsonb DEFAULT '{"faq": "faq", "blog": "blog", "links": "links", "vcard": "vcard", "contact": "contact", "thankYou": "thankyou", "portfolio": "portfolio", "privacyPolicy": "privacy-policy", "termsOfService": "terms-of-service"}'::jsonb,
    admin_background_color text DEFAULT '#0F1729'::text,
    admin_sidebar_color text DEFAULT '#1D283A'::text,
    review_request_enabled boolean DEFAULT false,
    review_request_delay_hours integer DEFAULT 24,
    review_request_channel text DEFAULT 'email'::text,
    review_request_link text DEFAULT ''::text,
    review_request_sms_template text DEFAULT ''::text,
    review_request_email_template text DEFAULT ''::text,
    tenant_id integer NOT NULL,
    form_config jsonb,
    logo_avatar_full text DEFAULT ''::text,
    logo_avatar_mark text DEFAULT ''::text
);

ALTER TABLE ONLY public.company_settings FORCE ROW LEVEL SECURITY;


--
-- Name: company_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.company_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: company_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.company_settings_id_seq OWNED BY public.company_settings.id;


--
-- Name: content_revisions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.content_revisions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    entity text NOT NULL,
    entity_id text NOT NULL,
    snapshot jsonb NOT NULL,
    source text NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: contract_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.contract_events (
    id uuid NOT NULL,
    contract_id uuid NOT NULL,
    type text NOT NULL,
    occurred_at timestamp with time zone NOT NULL,
    actor text NOT NULL,
    ip_address text,
    user_agent text
);


--
-- Name: contracts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.contracts (
    id uuid NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    company_name text NOT NULL,
    company_email text NOT NULL,
    signer_name text NOT NULL,
    signer_email text NOT NULL,
    language text DEFAULT 'en'::text NOT NULL,
    expires_in_days integer DEFAULT 30 NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    created_by text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    sent_at timestamp with time zone,
    expires_at timestamp with time zone,
    signed_at timestamp with time zone,
    snapshot jsonb,
    document_hash text,
    receipt jsonb,
    challenge jsonb,
    access_token_hash text,
    access_expires_at timestamp with time zone,
    email_verified_at timestamp with time zone,
    CONSTRAINT contracts_expires_in_days_check CHECK (((expires_in_days >= 1) AND (expires_in_days <= 90))),
    CONSTRAINT contracts_language_check CHECK ((language = ANY (ARRAY['en'::text, 'pt'::text]))),
    CONSTRAINT contracts_record_state CHECK ((((status = 'draft'::text) AND (snapshot IS NULL) AND (receipt IS NULL) AND (signed_at IS NULL)) OR ((status = ANY (ARRAY['sent'::text, 'voided'::text])) AND (snapshot IS NOT NULL) AND (document_hash IS NOT NULL) AND (sent_at IS NOT NULL) AND (expires_at IS NOT NULL) AND (receipt IS NULL) AND (signed_at IS NULL)) OR ((status = 'signed'::text) AND (snapshot IS NOT NULL) AND (document_hash IS NOT NULL) AND (receipt IS NOT NULL) AND (signed_at IS NOT NULL)))),
    CONSTRAINT contracts_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'sent'::text, 'signed'::text, 'voided'::text])))
);


--
-- Name: conversation_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conversation_messages (
    id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    role text NOT NULL,
    content text NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    metadata jsonb,
    tenant_id integer NOT NULL
);

ALTER TABLE ONLY public.conversation_messages FORCE ROW LEVEL SECURITY;


--
-- Name: conversations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conversations (
    id uuid NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    last_message_at timestamp without time zone,
    first_page_url text,
    visitor_name text,
    visitor_phone text,
    visitor_email text,
    tenant_id integer NOT NULL
);

ALTER TABLE ONLY public.conversations FORCE ROW LEVEL SECURITY;


--
-- Name: customer_order_artwork; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_order_artwork (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    line_id uuid NOT NULL,
    revision integer NOT NULL,
    kind text NOT NULL,
    description text NOT NULL,
    file_ref text,
    filename text,
    content_type text,
    sha256 text,
    status text DEFAULT 'proposed'::text NOT NULL,
    approved_by text,
    approval_method text,
    approved_at timestamp with time zone,
    created_by_user_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT customer_order_artwork_kind_check CHECK ((kind = ANY (ARRAY['brief'::text, 'proof'::text]))),
    CONSTRAINT customer_order_artwork_revision_check CHECK ((revision > 0)),
    CONSTRAINT customer_order_artwork_status_check CHECK ((status = ANY (ARRAY['proposed'::text, 'approved'::text, 'superseded'::text])))
);


--
-- Name: customer_order_deliveries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_order_deliveries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    sale_id integer NOT NULL,
    status text DEFAULT 'confirmed'::text NOT NULL,
    actor_user_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT customer_order_deliveries_status_check CHECK ((status = ANY (ARRAY['confirmed'::text, 'reversed'::text])))
);


--
-- Name: customer_order_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_order_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    action text NOT NULL,
    command_key text NOT NULL,
    fingerprint text NOT NULL,
    actor_user_id text NOT NULL,
    detail jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: customer_order_lines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_order_lines (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    sequence integer NOT NULL,
    quantity integer NOT NULL,
    cancelled_quantity integer DEFAULT 0 NOT NULL,
    description text NOT NULL,
    sales_product_id integer NOT NULL,
    product_type text NOT NULL,
    face text NOT NULL,
    theme text,
    unit_price_cents integer NOT NULL,
    producer_organization_id integer NOT NULL,
    model_id uuid,
    version_id uuid,
    custom text DEFAULT 'standard'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT customer_order_lines_check CHECK (((cancelled_quantity >= 0) AND (cancelled_quantity <= quantity))),
    CONSTRAINT customer_order_lines_custom_check CHECK ((custom = ANY (ARRAY['standard'::text, 'custom'::text]))),
    CONSTRAINT customer_order_lines_quantity_check CHECK (((quantity > 0) AND (quantity <= 1000))),
    CONSTRAINT customer_order_lines_unit_price_cents_check CHECK ((unit_price_cents >= 0))
);


--
-- Name: customer_order_payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_order_payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    kind text NOT NULL,
    amount_cents integer NOT NULL,
    payment_method text,
    delivery_id uuid,
    reference_id uuid,
    reason text NOT NULL,
    actor_user_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT customer_order_payments_amount_cents_check CHECK ((amount_cents > 0)),
    CONSTRAINT customer_order_payments_kind_check CHECK ((kind = ANY (ARRAY['received'::text, 'applied'::text, 'refund'::text, 'retained'::text, 'release'::text])))
);


--
-- Name: customer_order_pieces; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_order_pieces (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    line_id uuid NOT NULL,
    tag_id uuid NOT NULL,
    state text DEFAULT 'allocated'::text NOT NULL,
    delivery_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT customer_order_pieces_state_check CHECK ((state = ANY (ARRAY['allocated'::text, 'delivered'::text, 'released'::text, 'damaged'::text, 'returned'::text])))
);


--
-- Name: customer_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id integer NOT NULL,
    lead_id integer NOT NULL,
    rep_id integer NOT NULL,
    visit_id integer,
    opportunity_id integer,
    currency text NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    notes text,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT customer_orders_currency_check CHECK ((currency ~ '^[A-Z]{3}$'::text)),
    CONSTRAINT customer_orders_revision_check CHECK ((revision > 0)),
    CONSTRAINT customer_orders_status_check CHECK ((status = ANY (ARRAY['open'::text, 'cancelled'::text])))
);


--
-- Name: deck_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.deck_documents (
    document_type text NOT NULL,
    document_id text NOT NULL,
    deck jsonb NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    renderer text DEFAULT 'legacy'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT deck_documents_document_type_check CHECK ((document_type = ANY (ARRAY['estimate'::text, 'presentation'::text]))),
    CONSTRAINT deck_documents_renderer_check CHECK ((renderer = ANY (ARRAY['legacy'::text, 'slides'::text]))),
    CONSTRAINT deck_documents_revision_check CHECK ((revision >= 1))
);


--
-- Name: deck_revisions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.deck_revisions (
    id integer NOT NULL,
    document_type text NOT NULL,
    document_id text NOT NULL,
    revision integer NOT NULL,
    deck jsonb NOT NULL,
    source text NOT NULL,
    actor text,
    summary text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT deck_revisions_document_type_check CHECK ((document_type = ANY (ARRAY['estimate'::text, 'presentation'::text]))),
    CONSTRAINT deck_revisions_revision_check CHECK ((revision >= 1)),
    CONSTRAINT deck_revisions_source_check CHECK ((source = ANY (ARRAY['admin'::text, 'mcp'::text, 'system'::text, 'restore'::text])))
);


--
-- Name: deck_revisions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.deck_revisions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: deck_revisions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.deck_revisions_id_seq OWNED BY public.deck_revisions.id;


--
-- Name: domains; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.domains (
    id integer NOT NULL,
    tenant_id integer NOT NULL,
    hostname text NOT NULL,
    is_primary boolean DEFAULT false NOT NULL,
    status text DEFAULT 'pending_verification'::text NOT NULL,
    cloudflare_hostname_id text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: domains_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.domains_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: domains_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.domains_id_seq OWNED BY public.domains.id;


--
-- Name: downloadable_apps; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.downloadable_apps (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    tagline text NOT NULL,
    description text NOT NULL,
    features jsonb DEFAULT '[]'::jsonb NOT NULL,
    releases jsonb DEFAULT '[]'::jsonb NOT NULL,
    is_published boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: estimate_guidelines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.estimate_guidelines (
    id integer NOT NULL,
    content text DEFAULT ''::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: estimate_guidelines_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.estimate_guidelines_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: estimate_guidelines_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.estimate_guidelines_id_seq OWNED BY public.estimate_guidelines.id;


--
-- Name: estimate_views; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.estimate_views (
    id integer NOT NULL,
    estimate_id integer NOT NULL,
    viewed_at timestamp without time zone DEFAULT now() NOT NULL,
    ip_address text
);


--
-- Name: estimate_views_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.estimate_views_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: estimate_views_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.estimate_views_id_seq OWNED BY public.estimate_views.id;


--
-- Name: estimates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.estimates (
    id integer NOT NULL,
    client_name text NOT NULL,
    slug text NOT NULL,
    note text,
    services jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    access_code text,
    company_name text,
    contact_name text,
    thumbnail_url text,
    thumbnail_signature text
);


--
-- Name: estimates_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.estimates_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: estimates_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.estimates_id_seq OWNED BY public.estimates.id;


--
-- Name: faqs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.faqs (
    id integer NOT NULL,
    question text NOT NULL,
    answer text NOT NULL,
    "order" integer DEFAULT 0,
    tenant_id integer NOT NULL
);

ALTER TABLE ONLY public.faqs FORCE ROW LEVEL SECURITY;


--
-- Name: faqs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.faqs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: faqs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.faqs_id_seq OWNED BY public.faqs.id;


--
-- Name: form_leads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.form_leads (
    id integer NOT NULL,
    session_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now(),
    nome text NOT NULL,
    email text,
    telefone text,
    cidade_estado text,
    tipo_negocio text,
    tipo_negocio_outro text,
    tempo_negocio text,
    experiencia_marketing text,
    orcamento_anuncios text,
    principal_desafio text,
    disponibilidade text,
    expectativa_resultado text,
    score_total integer DEFAULT 0 NOT NULL,
    classificacao public.lead_classificacao,
    score_tipo_negocio integer DEFAULT 0 NOT NULL,
    score_tempo_negocio integer DEFAULT 0 NOT NULL,
    score_experiencia integer DEFAULT 0 NOT NULL,
    score_orcamento integer DEFAULT 0 NOT NULL,
    score_desafio integer DEFAULT 0 NOT NULL,
    score_disponibilidade integer DEFAULT 0 NOT NULL,
    score_expectativa integer DEFAULT 0 NOT NULL,
    tempo_total_segundos integer,
    user_agent text,
    url_origem text,
    utm_source text,
    utm_medium text,
    utm_campaign text,
    status public.lead_status DEFAULT 'novo'::public.lead_status NOT NULL,
    form_completo boolean DEFAULT false NOT NULL,
    ultima_pergunta_respondida integer DEFAULT 0 NOT NULL,
    notificacao_enviada boolean DEFAULT false NOT NULL,
    data_contato timestamp without time zone,
    observacoes text,
    custom_answers jsonb DEFAULT '{}'::jsonb,
    ghl_contact_id text,
    ghl_sync_status text DEFAULT 'pending'::text,
    source text DEFAULT 'form'::text,
    conversation_id text,
    form_id integer,
    visitor_id integer,
    utm_content text,
    utm_term text,
    source_channel text,
    first_touch_source text,
    first_touch_medium text,
    first_touch_campaign text,
    last_touch_source text,
    last_touch_medium text,
    last_touch_campaign text,
    tenant_id integer NOT NULL,
    referrer_url text,
    language text DEFAULT 'en'::text NOT NULL
);

ALTER TABLE ONLY public.form_leads FORCE ROW LEVEL SECURITY;


--
-- Name: form_leads_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.form_leads_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: form_leads_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.form_leads_id_seq OWNED BY public.form_leads.id;


--
-- Name: forms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.forms (
    id integer NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    description text,
    is_default boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    config jsonb NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: forms_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.forms_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: forms_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.forms_id_seq OWNED BY public.forms.id;


--
-- Name: hub_access_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hub_access_events (
    id integer NOT NULL,
    live_id integer NOT NULL,
    participant_id integer,
    registration_id integer,
    event_type text NOT NULL,
    outcome text NOT NULL,
    matched_by text DEFAULT 'none'::text NOT NULL,
    phone_raw text,
    phone_normalized text,
    email_raw text,
    email_normalized text,
    ip_hash text,
    user_agent text,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    ghl_note_id text,
    ghl_sync_status text DEFAULT 'pending'::text NOT NULL,
    ghl_synced_at timestamp without time zone,
    ghl_sync_error text
);


--
-- Name: hub_access_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.hub_access_events_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: hub_access_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.hub_access_events_id_seq OWNED BY public.hub_access_events.id;


--
-- Name: hub_lives; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hub_lives (
    id integer NOT NULL,
    slug text NOT NULL,
    title text NOT NULL,
    description text,
    host_name text DEFAULT 'Skale Club'::text NOT NULL,
    timezone text DEFAULT 'America/Sao_Paulo'::text NOT NULL,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone,
    registration_opens_at timestamp with time zone,
    registration_closes_at timestamp with time zone,
    stream_url text,
    replay_url text,
    status text DEFAULT 'draft'::text NOT NULL,
    capacity integer,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: hub_lives_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.hub_lives_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: hub_lives_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.hub_lives_id_seq OWNED BY public.hub_lives.id;


--
-- Name: hub_participants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hub_participants (
    id integer NOT NULL,
    full_name text NOT NULL,
    phone_raw text,
    phone_normalized text,
    email_raw text,
    email_normalized text,
    source text DEFAULT 'hub'::text NOT NULL,
    notes text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    ghl_contact_id text,
    ghl_sync_status text DEFAULT 'pending'::text NOT NULL,
    ghl_last_synced_at timestamp without time zone,
    ghl_sync_error text,
    CONSTRAINT hub_participants_identity_check CHECK (((phone_raw IS NOT NULL) OR (email_raw IS NOT NULL)))
);


--
-- Name: hub_participants_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.hub_participants_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: hub_participants_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.hub_participants_id_seq OWNED BY public.hub_participants.id;


--
-- Name: hub_registrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hub_registrations (
    id integer NOT NULL,
    live_id integer NOT NULL,
    participant_id integer NOT NULL,
    status text DEFAULT 'registered'::text NOT NULL,
    source text DEFAULT 'hub-form'::text NOT NULL,
    notes text,
    registered_at timestamp without time zone DEFAULT now() NOT NULL,
    cancelled_at timestamp without time zone,
    attended_at timestamp without time zone,
    last_access_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: hub_registrations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.hub_registrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: hub_registrations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.hub_registrations_id_seq OWNED BY public.hub_registrations.id;


--
-- Name: integration_checks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.integration_checks (
    provider text NOT NULL,
    ok boolean NOT NULL,
    message text NOT NULL,
    checked_at timestamp with time zone DEFAULT now() NOT NULL,
    last_ok_at timestamp with time zone
);


--
-- Name: integration_deliveries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.integration_deliveries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id integer DEFAULT 1 NOT NULL,
    provider text NOT NULL,
    event_type text NOT NULL,
    aggregate_type text NOT NULL,
    aggregate_id integer NOT NULL,
    idempotency_key text NOT NULL,
    payload jsonb NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    attempt_count integer DEFAULT 0 NOT NULL,
    next_attempt_at timestamp without time zone DEFAULT now() NOT NULL,
    locked_at timestamp without time zone,
    locked_by text,
    response_status integer,
    provider_receipt_id text,
    provider_contact_id text,
    last_error_code text,
    last_error_message text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    delivered_at timestamp without time zone
);


--
-- Name: integration_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.integration_settings (
    id integer NOT NULL,
    provider text DEFAULT 'gohighlevel'::text NOT NULL,
    api_key text,
    location_id text,
    calendar_id text DEFAULT '2irhr47AR6K0AQkFqEQl'::text,
    is_enabled boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    tenant_id integer NOT NULL,
    config jsonb
);

ALTER TABLE ONLY public.integration_settings FORCE ROW LEVEL SECURITY;


--
-- Name: integration_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.integration_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: integration_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.integration_settings_id_seq OWNED BY public.integration_settings.id;


--
-- Name: landing_page_contents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.landing_page_contents (
    locale text NOT NULL,
    content jsonb NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT landing_page_contents_locale CHECK ((locale = ANY (ARRAY['en'::text, 'pt'::text, 'es'::text])))
);


--
-- Name: lead_customer_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lead_customer_contacts (
    lead_id integer NOT NULL,
    phone text NOT NULL,
    verified_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_user_id text,
    CONSTRAINT lead_customer_contacts_phone_check CHECK ((phone ~ '^\+[1-9][0-9]{7,14}$'::text))
);


--
-- Name: live_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.live_sessions (
    id uuid NOT NULL,
    source_kind text NOT NULL,
    source_id text NOT NULL,
    created_by text NOT NULL,
    snapshot jsonb NOT NULL,
    controller_hash text NOT NULL,
    audience_hash text,
    access_code_hash text,
    slide_index integer DEFAULT 0 NOT NULL,
    language text NOT NULL,
    revision integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'live'::text NOT NULL,
    last_command_id text,
    last_seen_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT live_sessions_language_check CHECK ((language = ANY (ARRAY['en'::text, 'pt-BR'::text]))),
    CONSTRAINT live_sessions_revision_check CHECK ((revision >= 0)),
    CONSTRAINT live_sessions_slide_index_check CHECK ((slide_index >= 0)),
    CONSTRAINT live_sessions_source_kind_check CHECK ((source_kind = ANY (ARRAY['presentation'::text, 'estimate'::text]))),
    CONSTRAINT live_sessions_status_check CHECK ((status = ANY (ARRAY['live'::text, 'ended'::text])))
);


--
-- Name: mcp_audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mcp_audit_logs (
    id integer NOT NULL,
    token_id uuid,
    token_prefix text NOT NULL,
    tool_name text NOT NULL,
    target_type text,
    target_id text,
    action text NOT NULL,
    result text NOT NULL,
    error_message text,
    ip_address text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: mcp_audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mcp_audit_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: mcp_audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.mcp_audit_logs_id_seq OWNED BY public.mcp_audit_logs.id;


--
-- Name: mcp_oauth_clients; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mcp_oauth_clients (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    client_id text NOT NULL,
    client_secret_hash text,
    client_name text,
    client_uri text,
    redirect_uris jsonb DEFAULT '[]'::jsonb NOT NULL,
    token_endpoint_auth_method text DEFAULT 'none'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: mcp_oauth_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mcp_oauth_codes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code_hash text NOT NULL,
    client_id text NOT NULL,
    user_id text NOT NULL,
    redirect_uri text NOT NULL,
    scope text NOT NULL,
    resource text,
    code_challenge text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: mcp_oauth_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mcp_oauth_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    token_hash text NOT NULL,
    kind text NOT NULL,
    client_id text NOT NULL,
    user_id text NOT NULL,
    scope text NOT NULL,
    resource text,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    last_used_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: mcp_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mcp_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    token_hash text NOT NULL,
    token_prefix text NOT NULL,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone,
    revoked_at timestamp with time zone
);


--
-- Name: notification_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notification_templates (
    id integer NOT NULL,
    event_key text NOT NULL,
    channel text NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    name text,
    subject text
);


--
-- Name: notification_templates_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.notification_templates_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: notification_templates_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.notification_templates_id_seq OWNED BY public.notification_templates.id;


--
-- Name: oauth_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.oauth_codes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    client_id text,
    redirect_uri text NOT NULL,
    code_challenge text NOT NULL,
    code_challenge_method text DEFAULT 'S256'::text NOT NULL,
    scope text,
    token_id uuid,
    raw_token text,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone
);


--
-- Name: organization_audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_audit_log (
    id bigint NOT NULL,
    organization_id integer NOT NULL,
    action text NOT NULL,
    target_rep_id integer,
    actor_user_id text,
    detail jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.organization_audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: organization_audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.organization_audit_log_id_seq OWNED BY public.organization_audit_log.id;


--
-- Name: organization_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_links (
    producer_id integer NOT NULL,
    seller_id integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_user_id text,
    CONSTRAINT organization_links_distinct_check CHECK ((producer_id <> seller_id))
);


--
-- Name: organization_memberships; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organization_memberships (
    id integer NOT NULL,
    organization_id integer NOT NULL,
    rep_id integer NOT NULL,
    role public.organization_member_role DEFAULT 'member'::public.organization_member_role NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    blocked_at timestamp with time zone,
    blocked_reason text,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: organization_memberships_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.organization_memberships_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: organization_memberships_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.organization_memberships_id_seq OWNED BY public.organization_memberships.id;


--
-- Name: organizations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organizations (
    id integer NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    prints_own_pieces boolean DEFAULT false NOT NULL,
    released_print_models text[],
    distribution text DEFAULT 'xpot'::text NOT NULL,
    CONSTRAINT organizations_distribution_check CHECK ((distribution = ANY (ARRAY['xpot'::text, 'own'::text])))
);


--
-- Name: organizations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.organizations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: organizations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.organizations_id_seq OWNED BY public.organizations.id;


--
-- Name: pages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    sections jsonb DEFAULT '[]'::jsonb NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    language text DEFAULT 'pt'::text NOT NULL,
    alternate_slug text
);


--
-- Name: portfolio_services; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.portfolio_services (
    id integer NOT NULL,
    slug text NOT NULL,
    title text NOT NULL,
    subtitle text NOT NULL,
    description text NOT NULL,
    price text NOT NULL,
    price_label text DEFAULT 'One-time'::text NOT NULL,
    badge_text text DEFAULT ''::text NOT NULL,
    features jsonb DEFAULT '[]'::jsonb,
    image_url text,
    icon_name text DEFAULT 'Rocket'::text,
    cta_text text NOT NULL,
    cta_button_color text DEFAULT '#406EF1'::text,
    background_color text DEFAULT 'bg-white'::text,
    text_color text DEFAULT 'text-slate-900'::text,
    accent_color text DEFAULT 'blue'::text,
    "order" integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    tool_url text,
    logo_icon_url text,
    popup_bg_image_url text,
    popup_slider_images jsonb DEFAULT '[]'::jsonb NOT NULL,
    popup_urls jsonb DEFAULT '[]'::jsonb NOT NULL,
    setup_price text,
    dashboard_image_url text,
    home_image_url text,
    category text,
    headline text
);


--
-- Name: portfolio_services_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.portfolio_services_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: portfolio_services_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.portfolio_services_id_seq OWNED BY public.portfolio_services.id;


--
-- Name: presentation_views; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.presentation_views (
    id integer NOT NULL,
    presentation_id uuid NOT NULL,
    viewed_at timestamp without time zone DEFAULT now() NOT NULL,
    ip_hash text
);


--
-- Name: presentation_views_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.presentation_views_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: presentation_views_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.presentation_views_id_seq OWNED BY public.presentation_views.id;


--
-- Name: presentations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.presentations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    slides jsonb DEFAULT '[]'::jsonb NOT NULL,
    guidelines_snapshot text,
    access_code text,
    version integer DEFAULT 1 NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    thumbnail_url text,
    thumbnail_signature text
);


--
-- Name: print_job_files; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.print_job_files (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    job_id uuid NOT NULL,
    kind text NOT NULL,
    file_ref text NOT NULL,
    filename text NOT NULL,
    bytes integer NOT NULL,
    sha256 text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT print_job_files_kind_check CHECK ((kind = ANY (ARRAY['3mf'::text, 'gcode_3mf'::text, 'serial_map'::text, 'report'::text, 'preview'::text])))
);


--
-- Name: print_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.print_jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    model_id uuid NOT NULL,
    version_id uuid NOT NULL,
    bed_label text NOT NULL,
    plates integer DEFAULT 1 NOT NULL,
    quantity integer NOT NULL,
    batch_id uuid,
    status text DEFAULT 'requested'::text NOT NULL,
    device_id uuid,
    report jsonb DEFAULT '{}'::jsonb NOT NULL,
    notes text,
    error_code text,
    error_message text,
    requested_by_user_id text,
    claimed_at timestamp with time zone,
    built_at timestamp with time zone,
    printed_at timestamp with time zone,
    last_event_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    send_requested_at timestamp with time zone,
    send_requested_by_user_id text,
    send_claimed_at timestamp with time zone,
    send_device_id uuid,
    sent_at timestamp with time zone,
    request_id uuid,
    plate_number integer,
    organization_id integer DEFAULT public.xpot_company_organization_id() NOT NULL,
    nfc_mount text,
    menu_font text,
    CONSTRAINT print_jobs_quantity_check CHECK (((quantity > 0) AND (plates > 0))),
    CONSTRAINT print_jobs_status_check CHECK ((status = ANY (ARRAY['requested'::text, 'building'::text, 'ready'::text, 'printing'::text, 'printed'::text, 'failed'::text, 'cancelled'::text])))
);


--
-- Name: print_model_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.print_model_versions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    model_id uuid NOT NULL,
    version integer NOT NULL,
    status text DEFAULT 'current'::text NOT NULL,
    builder text,
    params jsonb DEFAULT '{}'::jsonb NOT NULL,
    recipe jsonb DEFAULT '{}'::jsonb NOT NULL,
    beds jsonb DEFAULT '[]'::jsonb NOT NULL,
    consumes jsonb DEFAULT '[]'::jsonb NOT NULL,
    changelog text,
    fixes_batch_id uuid,
    source text DEFAULT 'admin'::text NOT NULL,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    preview jsonb,
    nfc_variants jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT print_model_versions_source_check CHECK ((source = ANY (ARRAY['admin'::text, 'mcp'::text, 'bench'::text]))),
    CONSTRAINT print_model_versions_status_check CHECK ((status = ANY (ARRAY['current'::text, 'superseded'::text])))
);


--
-- Name: print_models; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.print_models (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    description text,
    product_type text,
    face text,
    theme text,
    sales_product_id integer,
    batch_prefix text,
    status text DEFAULT 'design_needed'::text NOT NULL,
    current_version_id uuid,
    part_on_hand integer DEFAULT 0 NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    part_reorder_at integer,
    materials jsonb DEFAULT '[]'::jsonb NOT NULL,
    customer_order_line_id uuid,
    CONSTRAINT print_models_kind_check CHECK ((kind = ANY (ARRAY['serialized'::text, 'part'::text]))),
    CONSTRAINT print_models_part_reorder_check CHECK (((part_reorder_at IS NULL) OR (part_reorder_at >= 0))),
    CONSTRAINT print_models_status_check CHECK ((status = ANY (ARRAY['design_needed'::text, 'ready'::text, 'retired'::text])))
);


--
-- Name: print_part_movements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.print_part_movements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    model_id uuid NOT NULL,
    delta integer NOT NULL,
    reason text NOT NULL,
    job_id uuid,
    batch_id uuid,
    note text,
    actor_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT print_part_movements_reason_check CHECK ((reason = ANY (ARRAY['printed'::text, 'assembled'::text, 'used'::text, 'adjustment'::text])))
);


--
-- Name: print_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.print_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    model_id uuid NOT NULL,
    version_id uuid NOT NULL,
    bed_label text NOT NULL,
    quantity integer NOT NULL,
    notes text,
    source text DEFAULT 'admin'::text NOT NULL,
    requested_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id integer DEFAULT public.xpot_company_organization_id() NOT NULL,
    replaces_job_id uuid,
    customer_order_line_id uuid,
    nfc_mount text,
    menu_font text,
    CONSTRAINT print_requests_quantity_check CHECK ((quantity > 0))
);


--
-- Name: prospecting_candidates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prospecting_candidates (
    id integer NOT NULL,
    job_id integer NOT NULL,
    run_id integer NOT NULL,
    rep_id integer NOT NULL,
    lead_id integer,
    status public.prospecting_candidate_status DEFAULT 'discovered'::public.prospecting_candidate_status NOT NULL,
    source_id text,
    google_place_id text,
    name text NOT NULL,
    address text,
    city text,
    state text,
    postal_code text,
    country text DEFAULT 'US'::text,
    lat text,
    lng text,
    phone text,
    email text,
    website text,
    industry text,
    rating_permille integer,
    review_count integer,
    score integer DEFAULT 0 NOT NULL,
    score_reasons jsonb DEFAULT '[]'::jsonb NOT NULL,
    exclusion_reason text,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: prospecting_candidates_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.prospecting_candidates_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: prospecting_candidates_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.prospecting_candidates_id_seq OWNED BY public.prospecting_candidates.id;


--
-- Name: prospecting_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prospecting_jobs (
    id integer NOT NULL,
    rep_id integer NOT NULL,
    status public.prospecting_job_status DEFAULT 'draft'::public.prospecting_job_status NOT NULL,
    executor text DEFAULT 'google_maps_engine'::text NOT NULL,
    location text NOT NULL,
    searches jsonb DEFAULT '[]'::jsonb NOT NULL,
    max_results_per_search integer DEFAULT 30 NOT NULL,
    target_stops integer DEFAULT 24 NOT NULL,
    shift_duration_minutes integer DEFAULT 480 NOT NULL,
    default_visit_minutes integer DEFAULT 20 NOT NULL,
    auto_expand boolean DEFAULT true NOT NULL,
    max_expansion_km integer DEFAULT 30 NOT NULL,
    expansion_state jsonb DEFAULT '{}'::jsonb NOT NULL,
    filters jsonb DEFAULT '{}'::jsonb NOT NULL,
    hypothesis jsonb,
    result_count integer DEFAULT 0 NOT NULL,
    idempotency_key text,
    error_message text,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    route_planning_status text DEFAULT 'pending'::text NOT NULL,
    route_error_message text,
    CONSTRAINT prospecting_jobs_expansion_nonnegative CHECK ((max_expansion_km >= 0)),
    CONSTRAINT prospecting_jobs_max_results_positive CHECK ((max_results_per_search > 0)),
    CONSTRAINT prospecting_jobs_route_planning_status_check CHECK ((route_planning_status = ANY (ARRAY['pending'::text, 'building'::text, 'ready'::text, 'failed'::text]))),
    CONSTRAINT prospecting_jobs_shift_positive CHECK ((shift_duration_minutes > 0)),
    CONSTRAINT prospecting_jobs_target_stops_positive CHECK ((target_stops > 0)),
    CONSTRAINT prospecting_jobs_visit_positive CHECK ((default_visit_minutes > 0))
);


--
-- Name: prospecting_jobs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.prospecting_jobs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: prospecting_jobs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.prospecting_jobs_id_seq OWNED BY public.prospecting_jobs.id;


--
-- Name: prospecting_route_stops; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prospecting_route_stops (
    id integer NOT NULL,
    route_id integer NOT NULL,
    candidate_id integer,
    lead_id integer,
    visit_id integer,
    "position" integer NOT NULL,
    status public.prospecting_stop_status DEFAULT 'planned'::public.prospecting_stop_status NOT NULL,
    name text NOT NULL,
    address text,
    lat text NOT NULL,
    lng text NOT NULL,
    score integer DEFAULT 0 NOT NULL,
    score_reasons jsonb DEFAULT '[]'::jsonb NOT NULL,
    service_duration_seconds integer DEFAULT 1200 NOT NULL,
    travel_distance_meters integer DEFAULT 0 NOT NULL,
    travel_duration_seconds integer DEFAULT 0 NOT NULL,
    estimated_arrival_at timestamp with time zone,
    skip_reason text,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    origin text DEFAULT 'planned'::text NOT NULL,
    CONSTRAINT prospecting_route_stops_origin_check CHECK ((origin = ANY (ARRAY['planned'::text, 'ad_hoc'::text]))),
    CONSTRAINT prospecting_route_stops_position_positive CHECK (("position" > 0)),
    CONSTRAINT prospecting_route_stops_service_duration_positive CHECK ((service_duration_seconds > 0))
);


--
-- Name: prospecting_route_stops_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.prospecting_route_stops_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: prospecting_route_stops_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.prospecting_route_stops_id_seq OWNED BY public.prospecting_route_stops.id;


--
-- Name: prospecting_routes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prospecting_routes (
    id integer NOT NULL,
    rep_id integer NOT NULL,
    job_id integer,
    name text NOT NULL,
    route_date text NOT NULL,
    status public.prospecting_route_status DEFAULT 'draft'::public.prospecting_route_status NOT NULL,
    optimizer text DEFAULT 'heuristic_v1'::text NOT NULL,
    planned_start_at timestamp with time zone NOT NULL,
    planned_end_at timestamp with time zone,
    start_address text,
    start_lat text NOT NULL,
    start_lng text NOT NULL,
    end_address text,
    end_lat text,
    end_lng text,
    max_stops integer DEFAULT 60 NOT NULL,
    default_visit_minutes integer DEFAULT 20 NOT NULL,
    total_distance_meters integer DEFAULT 0 NOT NULL,
    total_duration_seconds integer DEFAULT 0 NOT NULL,
    optimization_meta jsonb DEFAULT '{}'::jsonb NOT NULL,
    published_at timestamp with time zone,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT prospecting_routes_max_stops_positive CHECK ((max_stops > 0)),
    CONSTRAINT prospecting_routes_route_date_format CHECK ((route_date ~ '^\d{4}-\d{2}-\d{2}$'::text))
);


--
-- Name: prospecting_routes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.prospecting_routes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: prospecting_routes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.prospecting_routes_id_seq OWNED BY public.prospecting_routes.id;


--
-- Name: prospecting_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prospecting_runs (
    id integer NOT NULL,
    job_id integer NOT NULL,
    rep_id integer NOT NULL,
    status public.prospecting_run_status DEFAULT 'queued'::public.prospecting_run_status NOT NULL,
    niche text NOT NULL,
    query text NOT NULL,
    location text NOT NULL,
    requested_max_results integer DEFAULT 30 NOT NULL,
    wave integer DEFAULT 0 NOT NULL,
    expansion_reason text,
    engine_job_id text,
    engine_input jsonb DEFAULT '{}'::jsonb NOT NULL,
    progress integer DEFAULT 0 NOT NULL,
    result_count integer DEFAULT 0 NOT NULL,
    error_message text,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT prospecting_runs_requested_max_positive CHECK ((requested_max_results > 0))
);


--
-- Name: prospecting_runs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.prospecting_runs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: prospecting_runs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.prospecting_runs_id_seq OWNED BY public.prospecting_runs.id;


--
-- Name: redirects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.redirects (
    id integer NOT NULL,
    slug text NOT NULL,
    destination_url text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: redirects_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.redirects_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: redirects_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.redirects_id_seq OWNED BY public.redirects.id;


--
-- Name: resend_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.resend_settings (
    id integer NOT NULL,
    enabled boolean DEFAULT false,
    api_key text,
    from_name text,
    from_email text,
    to_emails jsonb DEFAULT '[]'::jsonb,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: resend_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.resend_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: resend_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.resend_settings_id_seq OWNED BY public.resend_settings.id;


--
-- Name: sales_lead_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_lead_contacts (
    id integer NOT NULL,
    lead_id integer NOT NULL,
    name text NOT NULL,
    job_title text,
    email text,
    phone text,
    is_primary boolean DEFAULT false NOT NULL,
    ghl_contact_id text,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: sales_account_contacts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_account_contacts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_account_contacts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_account_contacts_id_seq OWNED BY public.sales_lead_contacts.id;


--
-- Name: sales_lead_locations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_lead_locations (
    id integer NOT NULL,
    lead_id integer NOT NULL,
    label text DEFAULT 'Main'::text NOT NULL,
    address_line_1 text NOT NULL,
    address_line_2 text,
    city text,
    state text,
    postal_code text,
    country text DEFAULT 'US'::text,
    lat text,
    lng text,
    geofence_radius_meters integer DEFAULT 150 NOT NULL,
    is_primary boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: sales_account_locations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_account_locations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_account_locations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_account_locations_id_seq OWNED BY public.sales_lead_locations.id;


--
-- Name: sales_leads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_leads (
    id integer NOT NULL,
    name text NOT NULL,
    legal_name text,
    website text,
    phone text,
    email text,
    industry text,
    source text DEFAULT 'manual'::text NOT NULL,
    status public.sales_lead_status DEFAULT 'lead'::public.sales_lead_status NOT NULL,
    owner_rep_id integer,
    territory_name text,
    ghl_contact_id text,
    ghl_company_id text,
    last_visit_at timestamp without time zone,
    next_visit_due_at timestamp without time zone,
    notes text,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now(),
    social_urls jsonb DEFAULT '[]'::jsonb,
    photos jsonb DEFAULT '[]'::jsonb,
    xphere_ref text,
    google_place_id text,
    organization_id integer NOT NULL
);


--
-- Name: sales_accounts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_accounts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_accounts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_accounts_id_seq OWNED BY public.sales_leads.id;


--
-- Name: sales_app_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_app_settings (
    id integer NOT NULL,
    check_in_requires_gps boolean DEFAULT true NOT NULL,
    default_geofence_radius_meters integer DEFAULT 150 NOT NULL,
    allow_manual_override boolean DEFAULT true NOT NULL,
    offline_queue_enabled boolean DEFAULT true NOT NULL,
    default_pipeline_key text,
    default_stage_key text,
    default_task_template text,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: sales_app_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_app_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_app_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_app_settings_id_seq OWNED BY public.sales_app_settings.id;


--
-- Name: sales_consignment_movements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_consignment_movements (
    id integer NOT NULL,
    consignment_id integer NOT NULL,
    rep_id integer NOT NULL,
    visit_id integer,
    sale_id integer,
    type public.sales_consignment_movement_type NOT NULL,
    quantity integer DEFAULT 0 NOT NULL,
    counted_remaining integer,
    on_hand_before integer NOT NULL,
    on_hand_after integer NOT NULL,
    unit_price_cents integer,
    amount_cents integer,
    occurred_at timestamp without time zone DEFAULT now() NOT NULL,
    notes text,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: sales_consignment_movements_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_consignment_movements_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_consignment_movements_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_consignment_movements_id_seq OWNED BY public.sales_consignment_movements.id;


--
-- Name: sales_consignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_consignments (
    id integer NOT NULL,
    lead_id integer NOT NULL,
    product_id integer NOT NULL,
    rep_id integer NOT NULL,
    status public.sales_consignment_status DEFAULT 'active'::public.sales_consignment_status NOT NULL,
    unit_price_cents integer NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    quantity_on_hand integer DEFAULT 0 NOT NULL,
    total_deposited integer DEFAULT 0 NOT NULL,
    total_sold integer DEFAULT 0 NOT NULL,
    total_returned integer DEFAULT 0 NOT NULL,
    total_settled_cents integer DEFAULT 0 NOT NULL,
    settlement_interval_days integer DEFAULT 30 NOT NULL,
    opened_at timestamp without time zone DEFAULT now() NOT NULL,
    last_settlement_at timestamp without time zone,
    next_visit_due_at timestamp without time zone,
    closed_at timestamp without time zone,
    notes text,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now(),
    organization_id integer NOT NULL,
    CONSTRAINT sales_consignments_on_hand_nonnegative CHECK ((quantity_on_hand >= 0))
);


--
-- Name: sales_consignments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_consignments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_consignments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_consignments_id_seq OWNED BY public.sales_consignments.id;


--
-- Name: sales_opportunities_local; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_opportunities_local (
    id integer NOT NULL,
    lead_id integer NOT NULL,
    rep_id integer NOT NULL,
    visit_id integer,
    title text NOT NULL,
    pipeline_key text,
    stage_key text,
    value integer DEFAULT 0 NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    status public.sales_opportunity_status DEFAULT 'open'::public.sales_opportunity_status NOT NULL,
    close_date timestamp without time zone,
    loss_reason text,
    notes text,
    ghl_opportunity_id text,
    sync_status public.sales_sync_status DEFAULT 'pending'::public.sales_sync_status NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: sales_opportunities_local_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_opportunities_local_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_opportunities_local_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_opportunities_local_id_seq OWNED BY public.sales_opportunities_local.id;


--
-- Name: sales_product_price_tiers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_product_price_tiers (
    id integer NOT NULL,
    product_id integer NOT NULL,
    label text,
    min_quantity integer NOT NULL,
    unit_price_cents integer NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    CONSTRAINT sales_product_price_tiers_min_qty_positive CHECK ((min_quantity > 0))
);


--
-- Name: sales_product_price_tiers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_product_price_tiers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_product_price_tiers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_product_price_tiers_id_seq OWNED BY public.sales_product_price_tiers.id;


--
-- Name: sales_products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_products (
    id integer NOT NULL,
    sku text,
    name text NOT NULL,
    description text,
    kind public.sales_product_kind DEFAULT 'physical'::public.sales_product_kind NOT NULL,
    category text,
    unit_label text DEFAULT 'unit'::text NOT NULL,
    base_price_cents integer DEFAULT 0 NOT NULL,
    suggested_retail_cents integer,
    cost_cents integer,
    currency text DEFAULT 'USD'::text NOT NULL,
    consignable boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: sales_products_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_products_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_products_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_products_id_seq OWNED BY public.sales_products.id;


--
-- Name: sales_push_subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_push_subscriptions (
    id integer NOT NULL,
    rep_id integer NOT NULL,
    endpoint text NOT NULL,
    p256dh text NOT NULL,
    auth text NOT NULL,
    user_agent text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sales_push_subscriptions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_push_subscriptions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_push_subscriptions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_push_subscriptions_id_seq OWNED BY public.sales_push_subscriptions.id;


--
-- Name: sales_reps; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_reps (
    id integer NOT NULL,
    user_id text NOT NULL,
    display_name text NOT NULL,
    email text,
    phone text,
    team text,
    role public.sales_rep_role DEFAULT 'rep'::public.sales_rep_role NOT NULL,
    vcard_id integer,
    ghl_user_id text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now(),
    avatar_url text,
    modules text[] DEFAULT '{visits,tags}'::text[] NOT NULL,
    blocked_at timestamp without time zone,
    blocked_reason text,
    wholesale_code text,
    deleted_at timestamp without time zone,
    cost_policy text DEFAULT 'acquisition'::text NOT NULL,
    cost_policy_configured_at timestamp without time zone,
    cost_policy_configured_by_user_id text,
    home_address text,
    home_lat text,
    home_lng text,
    route_return_home boolean DEFAULT false NOT NULL,
    refused_at timestamp with time zone,
    CONSTRAINT sales_reps_cost_policy_check CHECK ((cost_policy = ANY (ARRAY['zero'::text, 'acquisition'::text]))),
    CONSTRAINT sales_reps_modules_check CHECK ((modules <@ ARRAY['visits'::text, 'tags'::text]))
);


--
-- Name: sales_reps_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_reps_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_reps_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_reps_id_seq OWNED BY public.sales_reps.id;


--
-- Name: sales_sale_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_sale_items (
    id integer NOT NULL,
    sale_id integer NOT NULL,
    product_id integer,
    description text NOT NULL,
    quantity integer DEFAULT 1 NOT NULL,
    unit_price_cents integer DEFAULT 0 NOT NULL,
    unit_cost_cents integer DEFAULT 0 NOT NULL,
    total_cents integer DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    allocated_discount_cents integer DEFAULT 0 NOT NULL,
    net_total_cents integer DEFAULT 0 NOT NULL,
    CONSTRAINT sales_sale_items_qty_positive CHECK ((quantity > 0))
);


--
-- Name: sales_sale_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_sale_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_sale_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_sale_items_id_seq OWNED BY public.sales_sale_items.id;


--
-- Name: sales_sale_tags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_sale_tags (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sale_id integer NOT NULL,
    sale_item_id integer NOT NULL,
    tag_id uuid NOT NULL,
    acquisition_unit_id uuid,
    cost_basis_cents integer NOT NULL,
    cost_source text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    sold_at timestamp with time zone DEFAULT now() NOT NULL,
    ended_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT sales_sale_tags_cost_basis_cents_check CHECK ((cost_basis_cents >= 0)),
    CONSTRAINT sales_sale_tags_cost_source_check CHECK ((cost_source = ANY (ARRAY['policy_zero'::text, 'manual_override'::text, 'acquisition'::text, 'sale_item'::text]))),
    CONSTRAINT sales_sale_tags_status_check CHECK ((status = ANY (ARRAY['active'::text, 'cancelled'::text, 'returned'::text])))
);


--
-- Name: sales_sales; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_sales (
    id integer NOT NULL,
    lead_id integer NOT NULL,
    rep_id integer NOT NULL,
    visit_id integer,
    consignment_id integer,
    kind public.sales_sale_kind DEFAULT 'direct'::public.sales_sale_kind NOT NULL,
    status public.sales_sale_status DEFAULT 'completed'::public.sales_sale_status NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    subtotal_cents integer DEFAULT 0 NOT NULL,
    discount_cents integer DEFAULT 0 NOT NULL,
    total_cents integer DEFAULT 0 NOT NULL,
    payment_status public.sales_payment_status DEFAULT 'paid'::public.sales_payment_status NOT NULL,
    payment_method text,
    paid_cents integer DEFAULT 0 NOT NULL,
    paid_at timestamp without time zone,
    sold_at timestamp without time zone DEFAULT now() NOT NULL,
    notes text,
    cancelled_at timestamp without time zone,
    cancel_reason text,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now(),
    source text DEFAULT 'sales'::text NOT NULL,
    idempotency_key text,
    idempotency_fingerprint text,
    organization_id integer NOT NULL
);


--
-- Name: sales_sales_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_sales_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_sales_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_sales_id_seq OWNED BY public.sales_sales.id;


--
-- Name: sales_sync_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_sync_events (
    id integer NOT NULL,
    provider text DEFAULT 'gohighlevel'::text NOT NULL,
    entity_type text NOT NULL,
    entity_id text NOT NULL,
    direction public.sales_sync_direction DEFAULT 'outbound'::public.sales_sync_direction NOT NULL,
    status public.sales_sync_status DEFAULT 'pending'::public.sales_sync_status NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb,
    attempt_count integer DEFAULT 0 NOT NULL,
    last_error text,
    last_attempt_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: sales_sync_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_sync_events_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_sync_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_sync_events_id_seq OWNED BY public.sales_sync_events.id;


--
-- Name: sales_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_tasks (
    id integer NOT NULL,
    lead_id integer,
    visit_id integer,
    opportunity_id integer,
    rep_id integer NOT NULL,
    type text DEFAULT 'follow_up'::text NOT NULL,
    title text NOT NULL,
    description text,
    due_at timestamp without time zone,
    status public.sales_task_status DEFAULT 'pending'::public.sales_task_status NOT NULL,
    ghl_task_id text,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now(),
    organization_id integer NOT NULL,
    created_by_rep_id integer,
    priority text DEFAULT 'medium'::text NOT NULL,
    source text DEFAULT 'manual'::text NOT NULL,
    idempotency_key text,
    completed_at timestamp without time zone,
    cancelled_at timestamp without time zone,
    xphere_task_id text,
    xphere_updated_at timestamp without time zone,
    customer_order_id uuid,
    CONSTRAINT sales_tasks_priority_check CHECK ((priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text]))),
    CONSTRAINT sales_tasks_source_check CHECK ((source = ANY (ARRAY['manual'::text, 'voice'::text, 'mcp'::text, 'automation'::text, 'integration'::text]))),
    CONSTRAINT sales_tasks_type_check CHECK ((type = ANY (ARRAY['follow_up'::text, 'call'::text, 'visit'::text, 'send_quote'::text, 'collect_payment'::text, 'check_consignment'::text, 'restock'::text, 'other'::text])))
);


--
-- Name: sales_tasks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_tasks_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_tasks_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_tasks_id_seq OWNED BY public.sales_tasks.id;


--
-- Name: sales_visit_actions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_visit_actions (
    id integer NOT NULL,
    visit_id integer NOT NULL,
    lead_id integer NOT NULL,
    rep_id integer NOT NULL,
    type public.sales_visit_action_type NOT NULL,
    status public.sales_visit_action_status DEFAULT 'proposed'::public.sales_visit_action_status NOT NULL,
    payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    evidence text,
    confidence integer,
    result_ref text,
    error text,
    applied_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: sales_visit_actions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_visit_actions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_visit_actions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_visit_actions_id_seq OWNED BY public.sales_visit_actions.id;


--
-- Name: sales_visit_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_visit_notes (
    id integer NOT NULL,
    visit_id integer NOT NULL,
    summary text,
    outcome text,
    sentiment text,
    objections text,
    competitor_mentioned text,
    next_step text,
    follow_up_required boolean DEFAULT false NOT NULL,
    created_by_rep_id integer,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now(),
    audio_transcription text,
    audio_url text,
    audio_duration_seconds integer,
    attendee_name text,
    summary_completed_at timestamp with time zone
);


--
-- Name: sales_visit_notes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_visit_notes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_visit_notes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_visit_notes_id_seq OWNED BY public.sales_visit_notes.id;


--
-- Name: sales_visits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales_visits (
    id integer NOT NULL,
    rep_id integer NOT NULL,
    lead_id integer NOT NULL,
    location_id integer,
    status public.sales_visit_status DEFAULT 'planned'::public.sales_visit_status NOT NULL,
    scheduled_at timestamp without time zone,
    checked_in_at timestamp without time zone,
    checked_out_at timestamp without time zone,
    duration_seconds integer,
    check_in_lat text,
    check_in_lng text,
    check_out_lat text,
    check_out_lng text,
    distance_from_target_meters integer,
    gps_accuracy_meters integer,
    validation_status public.sales_visit_validation_status DEFAULT 'gps_unavailable'::public.sales_visit_validation_status NOT NULL,
    manual_override_reason text,
    source text DEFAULT 'mobile'::text NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now(),
    expired_at timestamp without time zone
);


--
-- Name: sales_visits_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_visits_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_visits_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_visits_id_seq OWNED BY public.sales_visits.id;


--
-- Name: service_areas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.service_areas (
    id integer NOT NULL,
    name text NOT NULL,
    city text NOT NULL,
    state text NOT NULL,
    country text DEFAULT 'BR'::text NOT NULL,
    slug text NOT NULL,
    lat text,
    lng text,
    description text,
    meta_description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    tenant_id integer NOT NULL
);

ALTER TABLE ONLY public.service_areas FORCE ROW LEVEL SECURITY;


--
-- Name: service_areas_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.service_areas_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: service_areas_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.service_areas_id_seq OWNED BY public.service_areas.id;


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    sid text NOT NULL,
    sess jsonb NOT NULL,
    expire timestamp without time zone NOT NULL
);


--
-- Name: system_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.system_events (
    id integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    level text NOT NULL,
    source text NOT NULL,
    message text NOT NULL,
    detail text,
    context jsonb DEFAULT '{}'::jsonb NOT NULL,
    rep_id integer,
    fingerprint text NOT NULL,
    CONSTRAINT system_events_level_check CHECK ((level = ANY (ARRAY['error'::text, 'warn'::text])))
);


--
-- Name: system_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.system_events_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: system_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.system_events_id_seq OWNED BY public.system_events.id;


--
-- Name: system_heartbeats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.system_heartbeats (
    id integer NOT NULL,
    source text DEFAULT 'vercel-cron'::text NOT NULL,
    note text DEFAULT ''::text,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: system_heartbeats_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.system_heartbeats_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: system_heartbeats_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.system_heartbeats_id_seq OWNED BY public.system_heartbeats.id;


--
-- Name: tag_acquisition_lines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_acquisition_lines (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    acquisition_id uuid NOT NULL,
    sales_product_id integer,
    external_sku text,
    quantity integer NOT NULL,
    subtotal_cents integer NOT NULL,
    unit_cost_cents integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tag_acquisition_lines_quantity_check CHECK ((quantity > 0)),
    CONSTRAINT tag_acquisition_lines_subtotal_cents_check CHECK ((subtotal_cents >= 0)),
    CONSTRAINT tag_acquisition_lines_unit_cost_cents_check CHECK ((unit_cost_cents >= 0))
);


--
-- Name: tag_acquisition_units; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_acquisition_units (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    acquisition_line_id uuid NOT NULL,
    tag_id uuid NOT NULL,
    unit_cost_cents integer NOT NULL,
    override_cost_cents integer,
    override_reason text,
    overridden_by_user_id text,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    returned_at timestamp with time zone,
    CONSTRAINT tag_acquisition_units_override_cost_cents_check CHECK ((override_cost_cents >= 0)),
    CONSTRAINT tag_acquisition_units_unit_cost_cents_check CHECK ((unit_cost_cents >= 0))
);


--
-- Name: tag_acquisitions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_acquisitions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    rep_id integer NOT NULL,
    kit_id uuid,
    source text NOT NULL,
    external_ref text,
    external_payload_hash text,
    currency text DEFAULT 'USD'::text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    purchased_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id integer DEFAULT public.xpot_company_organization_id() NOT NULL,
    fulfilled_from_organization_id integer,
    CONSTRAINT tag_acquisitions_source_check CHECK ((source = ANY (ARRAY['stuscle'::text, 'manual'::text, 'house'::text, 'migration'::text]))),
    CONSTRAINT tag_acquisitions_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'fulfilled'::text, 'cancelled'::text])))
);


--
-- Name: tag_batches; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_batches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    batch_code text NOT NULL,
    name text NOT NULL,
    product_type text NOT NULL,
    vendor text,
    quantity integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    notes text,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    face text,
    sales_product_id integer,
    closed_at timestamp with time zone,
    closed_by_user_id text,
    reopened_at timestamp with time zone,
    reopened_by_user_id text,
    reopen_reason text,
    code_source text DEFAULT 'scanned'::text NOT NULL,
    print_job_id uuid,
    organization_id integer DEFAULT public.xpot_company_organization_id() NOT NULL,
    CONSTRAINT tag_batches_code_source_check CHECK ((code_source = ANY (ARRAY['issued'::text, 'scanned'::text]))),
    CONSTRAINT tag_batches_product_type_check CHECK ((product_type = ANY (ARRAY['large_stand'::text, 'small_stand'::text, 'large_sign'::text, 'small_sign'::text, 'large_plate'::text, 'small_plate'::text, 'google_review_sign'::text, 'business_card'::text, 'keychain'::text, 'safety_tag'::text, 'menu_tag'::text, 'booking_tag'::text, 'custom'::text]))),
    CONSTRAINT tag_batches_quantity_check CHECK ((quantity >= 0)),
    CONSTRAINT tag_batches_status_check CHECK ((status = ANY (ARRAY['open'::text, 'closed'::text, 'cancelled'::text])))
);


--
-- Name: tag_destination_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_destination_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tag_id uuid NOT NULL,
    previous_url text,
    new_url text,
    previous_destination_type text,
    new_destination_type text,
    changed_by_user_id text,
    reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: tag_direct_writes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_direct_writes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    lead_id integer,
    rep_id integer,
    url text NOT NULL,
    label text,
    method text DEFAULT 'web_nfc'::text NOT NULL,
    verified boolean DEFAULT false NOT NULL,
    written_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tag_direct_writes_method_check CHECK ((method = ANY (ARRAY['web_nfc'::text, 'manual'::text])))
);


--
-- Name: tag_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_events (
    id bigint NOT NULL,
    tag_id uuid NOT NULL,
    lead_id integer,
    rep_id integer,
    access_method text NOT NULL,
    event_type text NOT NULL,
    occurred_at timestamp with time zone DEFAULT now() NOT NULL,
    visitor_day_key text,
    device_type text,
    os_family text,
    browser_family text,
    country_code text,
    referrer text,
    is_bot boolean DEFAULT false NOT NULL,
    request_id text,
    CONSTRAINT tag_events_access_method_check CHECK ((access_method = ANY (ARRAY['qr'::text, 'nfc'::text]))),
    CONSTRAINT tag_events_event_type_check CHECK ((event_type = ANY (ARRAY['redirect'::text, 'inventory_scan'::text, 'disabled_scan'::text, 'misconfigured_scan'::text])))
);


--
-- Name: tag_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tag_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tag_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tag_events_id_seq OWNED BY public.tag_events.id;


--
-- Name: tag_journey_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_journey_entries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    kind text NOT NULL,
    action text,
    title text NOT NULL,
    content text,
    batch_id uuid,
    tag_id uuid,
    kit_id uuid,
    rep_id integer,
    lead_id integer,
    plan_id uuid,
    before_value text,
    after_value text,
    source text NOT NULL,
    actor text NOT NULL,
    actor_user_id text,
    actor_rep_id integer,
    status text DEFAULT 'active'::text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    occurred_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tag_journey_entries_action_check CHECK (((action IS NULL) OR (action ~ '^[a-z][a-z0-9_]{0,39}$'::text))),
    CONSTRAINT tag_journey_entries_actor_check CHECK ((actor = ANY (ARRAY['human'::text, 'ai'::text, 'system'::text]))),
    CONSTRAINT tag_journey_entries_kind_check CHECK ((kind = ANY (ARRAY['execution'::text, 'decision'::text, 'insight'::text, 'observation'::text, 'risk'::text, 'result'::text]))),
    CONSTRAINT tag_journey_entries_source_check CHECK ((source = ANY (ARRAY['system'::text, 'admin'::text, 'field'::text, 'mcp'::text]))),
    CONSTRAINT tag_journey_entries_status_check CHECK ((status = ANY (ARRAY['active'::text, 'needs_review'::text, 'archived'::text, 'superseded'::text])))
);


--
-- Name: tag_kit_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_kit_items (
    kit_id uuid NOT NULL,
    tag_id uuid,
    public_code text NOT NULL,
    batch_id uuid,
    handed_out_at timestamp with time zone DEFAULT now() NOT NULL,
    left_at timestamp with time zone,
    left_reason text,
    CONSTRAINT tag_kit_items_left_reason_check CHECK (((left_reason IS NULL) OR (left_reason = ANY (ARRAY['returned'::text, 'moved'::text]))))
);


--
-- Name: tag_kits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_kits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    rep_id integer NOT NULL,
    note text,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id integer NOT NULL,
    kit_number integer NOT NULL,
    source_organization_id integer
);


--
-- Name: tag_kits_kit_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tag_kits_kit_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tag_kits_kit_number_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tag_kits_kit_number_seq OWNED BY public.tag_kits.kit_number;


--
-- Name: tag_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    description text,
    batch_id uuid,
    tag_id uuid,
    kit_id uuid,
    lead_id integer,
    status text DEFAULT 'active'::text NOT NULL,
    outcome text,
    due_date date,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    closed_at timestamp with time zone,
    CONSTRAINT tag_plans_kind_check CHECK ((kind = ANY (ARRAY['strategy'::text, 'hypothesis'::text, 'experiment'::text, 'target'::text, 'task'::text]))),
    CONSTRAINT tag_plans_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'paused'::text, 'validated'::text, 'invalidated'::text, 'done'::text, 'cancelled'::text])))
);


--
-- Name: tag_provisioning_devices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_provisioning_devices (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    device_name text NOT NULL,
    platform text,
    app_version text,
    status text DEFAULT 'pairing'::text NOT NULL,
    pairing_code_hash text,
    pairing_expires_at timestamp with time zone,
    token_hash text,
    token_prefix text,
    last_seen_at timestamp with time zone,
    paired_at timestamp with time zone,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    revoked_at timestamp with time zone,
    capabilities jsonb DEFAULT '["nfc"]'::jsonb NOT NULL,
    printer_status jsonb,
    printer_status_at timestamp with time zone,
    organization_id integer DEFAULT public.xpot_company_organization_id() NOT NULL,
    CONSTRAINT tag_provisioning_devices_status_check CHECK ((status = ANY (ARRAY['pairing'::text, 'active'::text, 'revoked'::text])))
);


--
-- Name: tag_provisioning_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_provisioning_events (
    id bigint NOT NULL,
    job_id uuid,
    tag_id uuid,
    device_id uuid,
    event_type text NOT NULL,
    detail jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tag_provisioning_events_event_type_check CHECK ((event_type = ANY (ARRAY['job_created'::text, 'job_claimed'::text, 'job_cancelled'::text, 'job_expired'::text, 'reader_connected'::text, 'reader_disconnected'::text, 'tag_detected'::text, 'write_started'::text, 'write_completed'::text, 'verification_passed'::text, 'verification_failed'::text, 'lock_requested'::text, 'lock_completed'::text, 'erase_completed'::text, 'error'::text])))
);


--
-- Name: tag_provisioning_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tag_provisioning_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tag_provisioning_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tag_provisioning_events_id_seq OWNED BY public.tag_provisioning_events.id;


--
-- Name: tag_provisioning_jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_provisioning_jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tag_id uuid NOT NULL,
    expected_url text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    requested_by_user_id text,
    target_device_id uuid,
    claimed_by_device_id uuid,
    readback_url text,
    tag_type text,
    error_code text,
    error_message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    claimed_at timestamp with time zone,
    completed_at timestamp with time zone,
    expires_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tag_provisioning_jobs_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'claimed'::text, 'writing'::text, 'verifying'::text, 'succeeded'::text, 'failed'::text, 'cancelled'::text])))
);


--
-- Name: tag_showcase_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_showcase_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    description text,
    includes jsonb DEFAULT '[]'::jsonb NOT NULL,
    image_url text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    reference_price_cents integer,
    currency text DEFAULT 'USD'::text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    is_published boolean DEFAULT false NOT NULL,
    created_by_user_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    translations jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT tag_showcase_items_kind_check CHECK ((kind = ANY (ARRAY['model'::text, 'kit'::text]))),
    CONSTRAINT tag_showcase_items_price_check CHECK (((reference_price_cents IS NULL) OR (reference_price_cents >= 0)))
);


--
-- Name: tag_stock_movements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tag_stock_movements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tag_id uuid NOT NULL,
    movement_type text NOT NULL,
    from_stock_status text,
    to_stock_status text NOT NULL,
    from_ownership_type text,
    to_ownership_type text NOT NULL,
    from_custodian_rep_id integer,
    to_custodian_rep_id integer,
    reference_type text,
    reference_id text,
    actor_user_id text,
    reason text,
    idempotency_key text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tag_stock_movements_movement_type_check CHECK ((movement_type = ANY (ARRAY['migration'::text, 'issue'::text, 'intake'::text, 'transfer'::text, 'return'::text, 'reserve'::text, 'release'::text, 'sale'::text, 'internal_use'::text, 'damage'::text, 'loss'::text, 'restore'::text, 'retire'::text, 'adjustment'::text])))
);


--
-- Name: tags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tags (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    public_code text NOT NULL,
    serial_number integer,
    batch_id uuid,
    rep_id integer,
    kit_id uuid,
    lead_id integer,
    product_type text NOT NULL,
    status text DEFAULT 'inventory'::text NOT NULL,
    destination_type text,
    destination_url text,
    utm_enabled boolean DEFAULT false NOT NULL,
    utm_campaign text,
    label text,
    metadata jsonb,
    assigned_at timestamp with time zone,
    activated_at timestamp with time zone,
    disabled_at timestamp with time zone,
    sold_at timestamp with time zone,
    activated_by_rep_id integer,
    nfc_provisioning_status text DEFAULT 'not_programmed'::text NOT NULL,
    nfc_programmed_at timestamp with time zone,
    nfc_verified_at timestamp with time zone,
    nfc_locked_at timestamp with time zone,
    nfc_provisioning_device_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    face text,
    sales_product_id integer,
    organization_id integer NOT NULL,
    registered_at timestamp with time zone,
    registered_by_user_id text,
    scanned_payload text,
    intake_idempotency_key text,
    stock_status text DEFAULT 'available'::text NOT NULL,
    ownership_type text DEFAULT 'company'::text NOT NULL,
    custodian_rep_id integer,
    internal_use_note text,
    stock_updated_at timestamp with time zone DEFAULT now() NOT NULL,
    any_content boolean DEFAULT false NOT NULL,
    customer_order_line_id uuid,
    CONSTRAINT tags_active_has_destination CHECK (((status <> 'active'::text) OR ((destination_url IS NOT NULL) AND (destination_type IS NOT NULL)))),
    CONSTRAINT tags_destination_type_check CHECK (((destination_type IS NULL) OR (destination_type = ANY (ARRAY['google_review'::text, 'website'::text, 'booking'::text, 'vcard'::text, 'menu'::text, 'social'::text, 'custom'::text])))),
    CONSTRAINT tags_nfc_provisioning_status_check CHECK ((nfc_provisioning_status = ANY (ARRAY['not_programmed'::text, 'programmed'::text, 'verified'::text, 'locked'::text, 'failed'::text]))),
    CONSTRAINT tags_ownership_type_check CHECK ((ownership_type = ANY (ARRAY['company'::text, 'rep'::text, 'customer'::text]))),
    CONSTRAINT tags_product_type_check CHECK ((product_type = ANY (ARRAY['large_stand'::text, 'small_stand'::text, 'large_sign'::text, 'small_sign'::text, 'large_plate'::text, 'small_plate'::text, 'google_review_sign'::text, 'business_card'::text, 'keychain'::text, 'safety_tag'::text, 'menu_tag'::text, 'booking_tag'::text, 'custom'::text]))),
    CONSTRAINT tags_status_check CHECK ((status = ANY (ARRAY['inventory'::text, 'assigned'::text, 'active'::text, 'disabled'::text, 'retired'::text]))),
    CONSTRAINT tags_stock_status_check CHECK ((stock_status = ANY (ARRAY['pending'::text, 'available'::text, 'reserved'::text, 'internal_use'::text, 'sold'::text, 'damaged'::text, 'lost'::text, 'retired'::text])))
);


--
-- Name: telegram_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.telegram_settings (
    id integer NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    bot_token text,
    chat_id text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    chat_ids text[] DEFAULT ARRAY[]::text[] NOT NULL,
    approvals_enabled boolean DEFAULT false NOT NULL,
    approvals_bot_token text,
    approvals_chat_ids text[] DEFAULT ARRAY[]::text[] NOT NULL,
    webhook_secret text
);


--
-- Name: telegram_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.telegram_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: telegram_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.telegram_settings_id_seq OWNED BY public.telegram_settings.id;


--
-- Name: tenants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tenants (
    id integer NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    status public.tenant_status DEFAULT 'draft'::public.tenant_status NOT NULL,
    business_type text,
    contact_phone text,
    contact_email text,
    address_street text,
    address_city text,
    address_state text,
    address_postal_code text,
    address_country text DEFAULT 'BR'::text,
    branding jsonb DEFAULT '{}'::jsonb,
    seo_defaults jsonb DEFAULT '{}'::jsonb,
    plan_tier text DEFAULT 'standard'::text NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: tenants_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tenants_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tenants_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tenants_id_seq OWNED BY public.tenants.id;


--
-- Name: translations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.translations (
    id integer NOT NULL,
    source_text text NOT NULL,
    source_language text DEFAULT 'en'::text NOT NULL,
    target_language text NOT NULL,
    translated_text text NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: translations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.translations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: translations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.translations_id_seq OWNED BY public.translations.id;


--
-- Name: twilio_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.twilio_settings (
    id integer NOT NULL,
    enabled boolean DEFAULT false,
    account_sid text,
    auth_token text,
    from_phone_number text,
    to_phone_number text,
    to_phone_numbers jsonb DEFAULT '[]'::jsonb,
    notify_on_new_chat boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    tenant_id integer NOT NULL
);

ALTER TABLE ONLY public.twilio_settings FORCE ROW LEVEL SECURITY;


--
-- Name: twilio_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.twilio_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: twilio_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.twilio_settings_id_seq OWNED BY public.twilio_settings.id;


--
-- Name: user_tenants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_tenants (
    user_id text NOT NULL,
    tenant_id integer NOT NULL,
    role public.user_tenant_role DEFAULT 'viewer'::public.user_tenant_role NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id text DEFAULT gen_random_uuid() NOT NULL,
    email text,
    first_name text,
    last_name text,
    profile_image_url text,
    is_admin boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    phone text,
    last_seen_at timestamp with time zone
);


--
-- Name: vcards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vcards (
    id integer NOT NULL,
    username text NOT NULL,
    first_name text NOT NULL,
    last_name text NOT NULL,
    title text,
    organization text,
    cell_phone text,
    email text,
    url text,
    bio text,
    coupon_code text,
    coupon_amount text,
    avatar_url text,
    social_links jsonb DEFAULT '[]'::jsonb,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now(),
    view_count integer DEFAULT 0,
    download_count integer DEFAULT 0,
    last_viewed_at timestamp without time zone
);


--
-- Name: vcards_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.vcards_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: vcards_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.vcards_id_seq OWNED BY public.vcards.id;


--
-- Name: visitor_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.visitor_sessions (
    id integer NOT NULL,
    visitor_id uuid NOT NULL,
    ft_source text,
    ft_medium text,
    ft_campaign text,
    ft_term text,
    ft_content text,
    ft_id text,
    ft_landing_page text,
    ft_referrer text,
    ft_source_channel text,
    lt_source text,
    lt_medium text,
    lt_campaign text,
    lt_term text,
    lt_content text,
    lt_id text,
    lt_landing_page text,
    lt_referrer text,
    lt_source_channel text,
    device_type text,
    converted boolean DEFAULT false,
    first_seen_at timestamp without time zone DEFAULT now(),
    last_seen_at timestamp without time zone DEFAULT now()
);

ALTER TABLE ONLY public.visitor_sessions FORCE ROW LEVEL SECURITY;


--
-- Name: visitor_sessions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.visitor_sessions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: visitor_sessions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.visitor_sessions_id_seq OWNED BY public.visitor_sessions.id;


--
-- Name: whiteboards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.whiteboards (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    title text NOT NULL,
    scene jsonb DEFAULT '{"files": {}, "appState": {}, "elements": []}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now(),
    thumbnail_url text,
    version integer DEFAULT 1 NOT NULL
);


--
-- Name: xphere_integrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.xphere_integrations (
    id integer NOT NULL,
    user_id text NOT NULL,
    inbound_api_key text,
    api_key text,
    api_url text DEFAULT 'https://xphere.app'::text,
    is_enabled boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: xphere_integrations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.xphere_integrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: xphere_integrations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.xphere_integrations_id_seq OWNED BY public.xphere_integrations.id;


--
-- Name: xphere_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.xphere_settings (
    id integer NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    api_key text,
    key_prefix text,
    xphere_org_id text,
    xphere_org_name text,
    status text DEFAULT 'disconnected'::text NOT NULL,
    last_validated_at timestamp without time zone,
    last_success_at timestamp without time zone,
    last_error_at timestamp without time zone,
    last_error_code text,
    booking_enabled boolean DEFAULT false NOT NULL,
    booking_profile_slug text,
    in_person_event_slug text,
    online_event_slug text,
    visit_type_question_id text DEFAULT 'tipoVisita'::text NOT NULL,
    in_person_answer_value text DEFAULT 'presencial'::text NOT NULL,
    online_answer_value text DEFAULT 'online'::text NOT NULL,
    tenant_ref text DEFAULT 'skaleclub'::text NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);


--
-- Name: xphere_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.xphere_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: xphere_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.xphere_settings_id_seq OWNED BY public.xphere_settings.id;


--
-- Name: ai_generation_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_generation_logs ALTER COLUMN id SET DEFAULT nextval('public.ai_generation_logs_id_seq'::regclass);


--
-- Name: analytics_event_hits id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.analytics_event_hits ALTER COLUMN id SET DEFAULT nextval('public.analytics_event_hits_id_seq'::regclass);


--
-- Name: attribution_conversions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attribution_conversions ALTER COLUMN id SET DEFAULT nextval('public.attribution_conversions_id_seq'::regclass);


--
-- Name: auth_access_requests id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_access_requests ALTER COLUMN id SET DEFAULT nextval('public.auth_access_requests_id_seq'::regclass);


--
-- Name: auth_phone_codes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_phone_codes ALTER COLUMN id SET DEFAULT nextval('public.auth_phone_codes_id_seq'::regclass);


--
-- Name: blog_generation_jobs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_generation_jobs ALTER COLUMN id SET DEFAULT nextval('public.blog_generation_jobs_id_seq'::regclass);


--
-- Name: blog_post_feedback id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_post_feedback ALTER COLUMN id SET DEFAULT nextval('public.blog_post_feedback_id_seq'::regclass);


--
-- Name: blog_posts id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_posts ALTER COLUMN id SET DEFAULT nextval('public.blog_posts_id_seq'::regclass);


--
-- Name: blog_rss_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_rss_items ALTER COLUMN id SET DEFAULT nextval('public.blog_rss_items_id_seq'::regclass);


--
-- Name: blog_rss_sources id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_rss_sources ALTER COLUMN id SET DEFAULT nextval('public.blog_rss_sources_id_seq'::regclass);


--
-- Name: blog_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_settings ALTER COLUMN id SET DEFAULT nextval('public.blog_settings_id_seq'::regclass);


--
-- Name: bookings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings ALTER COLUMN id SET DEFAULT nextval('public.bookings_id_seq'::regclass);


--
-- Name: brand_guidelines id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_guidelines ALTER COLUMN id SET DEFAULT nextval('public.brand_guidelines_id_seq'::regclass);


--
-- Name: chat_integrations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_integrations ALTER COLUMN id SET DEFAULT nextval('public.chat_integrations_id_seq'::regclass);


--
-- Name: chat_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_settings ALTER COLUMN id SET DEFAULT nextval('public.chat_settings_id_seq'::regclass);


--
-- Name: company_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.company_settings ALTER COLUMN id SET DEFAULT nextval('public.company_settings_id_seq'::regclass);


--
-- Name: deck_revisions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deck_revisions ALTER COLUMN id SET DEFAULT nextval('public.deck_revisions_id_seq'::regclass);


--
-- Name: domains id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.domains ALTER COLUMN id SET DEFAULT nextval('public.domains_id_seq'::regclass);


--
-- Name: estimate_guidelines id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estimate_guidelines ALTER COLUMN id SET DEFAULT nextval('public.estimate_guidelines_id_seq'::regclass);


--
-- Name: estimate_views id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estimate_views ALTER COLUMN id SET DEFAULT nextval('public.estimate_views_id_seq'::regclass);


--
-- Name: estimates id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estimates ALTER COLUMN id SET DEFAULT nextval('public.estimates_id_seq'::regclass);


--
-- Name: faqs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faqs ALTER COLUMN id SET DEFAULT nextval('public.faqs_id_seq'::regclass);


--
-- Name: form_leads id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_leads ALTER COLUMN id SET DEFAULT nextval('public.form_leads_id_seq'::regclass);


--
-- Name: forms id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forms ALTER COLUMN id SET DEFAULT nextval('public.forms_id_seq'::regclass);


--
-- Name: hub_access_events id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_access_events ALTER COLUMN id SET DEFAULT nextval('public.hub_access_events_id_seq'::regclass);


--
-- Name: hub_lives id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_lives ALTER COLUMN id SET DEFAULT nextval('public.hub_lives_id_seq'::regclass);


--
-- Name: hub_participants id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_participants ALTER COLUMN id SET DEFAULT nextval('public.hub_participants_id_seq'::regclass);


--
-- Name: hub_registrations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_registrations ALTER COLUMN id SET DEFAULT nextval('public.hub_registrations_id_seq'::regclass);


--
-- Name: integration_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.integration_settings ALTER COLUMN id SET DEFAULT nextval('public.integration_settings_id_seq'::regclass);


--
-- Name: mcp_audit_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mcp_audit_logs ALTER COLUMN id SET DEFAULT nextval('public.mcp_audit_logs_id_seq'::regclass);


--
-- Name: notification_templates id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_templates ALTER COLUMN id SET DEFAULT nextval('public.notification_templates_id_seq'::regclass);


--
-- Name: organization_audit_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_audit_log ALTER COLUMN id SET DEFAULT nextval('public.organization_audit_log_id_seq'::regclass);


--
-- Name: organization_memberships id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_memberships ALTER COLUMN id SET DEFAULT nextval('public.organization_memberships_id_seq'::regclass);


--
-- Name: organizations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations ALTER COLUMN id SET DEFAULT nextval('public.organizations_id_seq'::regclass);


--
-- Name: portfolio_services id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.portfolio_services ALTER COLUMN id SET DEFAULT nextval('public.portfolio_services_id_seq'::regclass);


--
-- Name: presentation_views id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.presentation_views ALTER COLUMN id SET DEFAULT nextval('public.presentation_views_id_seq'::regclass);


--
-- Name: prospecting_candidates id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_candidates ALTER COLUMN id SET DEFAULT nextval('public.prospecting_candidates_id_seq'::regclass);


--
-- Name: prospecting_jobs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_jobs ALTER COLUMN id SET DEFAULT nextval('public.prospecting_jobs_id_seq'::regclass);


--
-- Name: prospecting_route_stops id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_route_stops ALTER COLUMN id SET DEFAULT nextval('public.prospecting_route_stops_id_seq'::regclass);


--
-- Name: prospecting_routes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_routes ALTER COLUMN id SET DEFAULT nextval('public.prospecting_routes_id_seq'::regclass);


--
-- Name: prospecting_runs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_runs ALTER COLUMN id SET DEFAULT nextval('public.prospecting_runs_id_seq'::regclass);


--
-- Name: redirects id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.redirects ALTER COLUMN id SET DEFAULT nextval('public.redirects_id_seq'::regclass);


--
-- Name: resend_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resend_settings ALTER COLUMN id SET DEFAULT nextval('public.resend_settings_id_seq'::regclass);


--
-- Name: sales_app_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_app_settings ALTER COLUMN id SET DEFAULT nextval('public.sales_app_settings_id_seq'::regclass);


--
-- Name: sales_consignment_movements id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignment_movements ALTER COLUMN id SET DEFAULT nextval('public.sales_consignment_movements_id_seq'::regclass);


--
-- Name: sales_consignments id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignments ALTER COLUMN id SET DEFAULT nextval('public.sales_consignments_id_seq'::regclass);


--
-- Name: sales_lead_contacts id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_lead_contacts ALTER COLUMN id SET DEFAULT nextval('public.sales_account_contacts_id_seq'::regclass);


--
-- Name: sales_lead_locations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_lead_locations ALTER COLUMN id SET DEFAULT nextval('public.sales_account_locations_id_seq'::regclass);


--
-- Name: sales_leads id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_leads ALTER COLUMN id SET DEFAULT nextval('public.sales_accounts_id_seq'::regclass);


--
-- Name: sales_opportunities_local id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_opportunities_local ALTER COLUMN id SET DEFAULT nextval('public.sales_opportunities_local_id_seq'::regclass);


--
-- Name: sales_product_price_tiers id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_product_price_tiers ALTER COLUMN id SET DEFAULT nextval('public.sales_product_price_tiers_id_seq'::regclass);


--
-- Name: sales_products id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_products ALTER COLUMN id SET DEFAULT nextval('public.sales_products_id_seq'::regclass);


--
-- Name: sales_push_subscriptions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_push_subscriptions ALTER COLUMN id SET DEFAULT nextval('public.sales_push_subscriptions_id_seq'::regclass);


--
-- Name: sales_reps id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_reps ALTER COLUMN id SET DEFAULT nextval('public.sales_reps_id_seq'::regclass);


--
-- Name: sales_sale_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sale_items ALTER COLUMN id SET DEFAULT nextval('public.sales_sale_items_id_seq'::regclass);


--
-- Name: sales_sales id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sales ALTER COLUMN id SET DEFAULT nextval('public.sales_sales_id_seq'::regclass);


--
-- Name: sales_sync_events id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sync_events ALTER COLUMN id SET DEFAULT nextval('public.sales_sync_events_id_seq'::regclass);


--
-- Name: sales_tasks id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_tasks ALTER COLUMN id SET DEFAULT nextval('public.sales_tasks_id_seq'::regclass);


--
-- Name: sales_visit_actions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visit_actions ALTER COLUMN id SET DEFAULT nextval('public.sales_visit_actions_id_seq'::regclass);


--
-- Name: sales_visit_notes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visit_notes ALTER COLUMN id SET DEFAULT nextval('public.sales_visit_notes_id_seq'::regclass);


--
-- Name: sales_visits id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visits ALTER COLUMN id SET DEFAULT nextval('public.sales_visits_id_seq'::regclass);


--
-- Name: service_areas id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_areas ALTER COLUMN id SET DEFAULT nextval('public.service_areas_id_seq'::regclass);


--
-- Name: system_events id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_events ALTER COLUMN id SET DEFAULT nextval('public.system_events_id_seq'::regclass);


--
-- Name: system_heartbeats id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_heartbeats ALTER COLUMN id SET DEFAULT nextval('public.system_heartbeats_id_seq'::regclass);


--
-- Name: tag_events id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_events ALTER COLUMN id SET DEFAULT nextval('public.tag_events_id_seq'::regclass);


--
-- Name: tag_kits kit_number; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_kits ALTER COLUMN kit_number SET DEFAULT nextval('public.tag_kits_kit_number_seq'::regclass);


--
-- Name: tag_provisioning_events id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_provisioning_events ALTER COLUMN id SET DEFAULT nextval('public.tag_provisioning_events_id_seq'::regclass);


--
-- Name: telegram_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.telegram_settings ALTER COLUMN id SET DEFAULT nextval('public.telegram_settings_id_seq'::regclass);


--
-- Name: tenants id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenants ALTER COLUMN id SET DEFAULT nextval('public.tenants_id_seq'::regclass);


--
-- Name: translations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.translations ALTER COLUMN id SET DEFAULT nextval('public.translations_id_seq'::regclass);


--
-- Name: twilio_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.twilio_settings ALTER COLUMN id SET DEFAULT nextval('public.twilio_settings_id_seq'::regclass);


--
-- Name: vcards id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vcards ALTER COLUMN id SET DEFAULT nextval('public.vcards_id_seq'::regclass);


--
-- Name: visitor_sessions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitor_sessions ALTER COLUMN id SET DEFAULT nextval('public.visitor_sessions_id_seq'::regclass);


--
-- Name: xphere_integrations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.xphere_integrations ALTER COLUMN id SET DEFAULT nextval('public.xphere_integrations_id_seq'::regclass);


--
-- Name: xphere_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.xphere_settings ALTER COLUMN id SET DEFAULT nextval('public.xphere_settings_id_seq'::regclass);


--
-- Name: _xpot_migrations _xpot_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public._xpot_migrations
    ADD CONSTRAINT _xpot_migrations_pkey PRIMARY KEY (name);


--
-- Name: ai_generation_logs ai_generation_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_generation_logs
    ADD CONSTRAINT ai_generation_logs_pkey PRIMARY KEY (id);


--
-- Name: analytics_event_hits analytics_event_hits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.analytics_event_hits
    ADD CONSTRAINT analytics_event_hits_pkey PRIMARY KEY (id);


--
-- Name: api_tokens api_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_tokens
    ADD CONSTRAINT api_tokens_pkey PRIMARY KEY (id);


--
-- Name: api_tokens api_tokens_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_tokens
    ADD CONSTRAINT api_tokens_token_hash_key UNIQUE (token_hash);


--
-- Name: app_branding app_branding_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_branding
    ADD CONSTRAINT app_branding_pkey PRIMARY KEY (id);


--
-- Name: attribution_conversions attribution_conversions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attribution_conversions
    ADD CONSTRAINT attribution_conversions_pkey PRIMARY KEY (id);


--
-- Name: auth_access_requests auth_access_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_access_requests
    ADD CONSTRAINT auth_access_requests_pkey PRIMARY KEY (id);


--
-- Name: auth_access_requests auth_access_requests_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_access_requests
    ADD CONSTRAINT auth_access_requests_user_id_key UNIQUE (user_id);


--
-- Name: auth_google_identities auth_google_identities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_google_identities
    ADD CONSTRAINT auth_google_identities_pkey PRIMARY KEY (project_id, subject);


--
-- Name: auth_phone_codes auth_phone_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_phone_codes
    ADD CONSTRAINT auth_phone_codes_pkey PRIMARY KEY (id);


--
-- Name: blog_generation_jobs blog_generation_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_generation_jobs
    ADD CONSTRAINT blog_generation_jobs_pkey PRIMARY KEY (id);


--
-- Name: blog_post_feedback blog_post_feedback_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_post_feedback
    ADD CONSTRAINT blog_post_feedback_pkey PRIMARY KEY (id);


--
-- Name: blog_posts blog_posts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_posts
    ADD CONSTRAINT blog_posts_pkey PRIMARY KEY (id);


--
-- Name: blog_rss_items blog_rss_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_rss_items
    ADD CONSTRAINT blog_rss_items_pkey PRIMARY KEY (id);


--
-- Name: blog_rss_sources blog_rss_sources_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_rss_sources
    ADD CONSTRAINT blog_rss_sources_pkey PRIMARY KEY (id);


--
-- Name: blog_settings blog_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_settings
    ADD CONSTRAINT blog_settings_pkey PRIMARY KEY (id);


--
-- Name: boards boards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.boards
    ADD CONSTRAINT boards_pkey PRIMARY KEY (id);


--
-- Name: boards boards_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.boards
    ADD CONSTRAINT boards_slug_key UNIQUE (slug);


--
-- Name: bookings bookings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_pkey PRIMARY KEY (id);


--
-- Name: bootstrap_tasks bootstrap_tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bootstrap_tasks
    ADD CONSTRAINT bootstrap_tasks_pkey PRIMARY KEY (name);


--
-- Name: brand_guidelines brand_guidelines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.brand_guidelines
    ADD CONSTRAINT brand_guidelines_pkey PRIMARY KEY (id);


--
-- Name: chat_integrations chat_integrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_integrations
    ADD CONSTRAINT chat_integrations_pkey PRIMARY KEY (id);


--
-- Name: chat_settings chat_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_settings
    ADD CONSTRAINT chat_settings_pkey PRIMARY KEY (id);


--
-- Name: company_settings company_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.company_settings
    ADD CONSTRAINT company_settings_pkey PRIMARY KEY (id);


--
-- Name: content_revisions content_revisions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.content_revisions
    ADD CONSTRAINT content_revisions_pkey PRIMARY KEY (id);


--
-- Name: contract_events contract_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contract_events
    ADD CONSTRAINT contract_events_pkey PRIMARY KEY (id);


--
-- Name: contracts contracts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_pkey PRIMARY KEY (id);


--
-- Name: conversation_messages conversation_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_messages
    ADD CONSTRAINT conversation_messages_pkey PRIMARY KEY (id);


--
-- Name: conversations conversations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_pkey PRIMARY KEY (id);


--
-- Name: customer_order_artwork customer_order_artwork_line_id_revision_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_artwork
    ADD CONSTRAINT customer_order_artwork_line_id_revision_key UNIQUE (line_id, revision);


--
-- Name: customer_order_artwork customer_order_artwork_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_artwork
    ADD CONSTRAINT customer_order_artwork_pkey PRIMARY KEY (id);


--
-- Name: customer_order_deliveries customer_order_deliveries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_deliveries
    ADD CONSTRAINT customer_order_deliveries_pkey PRIMARY KEY (id);


--
-- Name: customer_order_deliveries customer_order_deliveries_sale_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_deliveries
    ADD CONSTRAINT customer_order_deliveries_sale_id_key UNIQUE (sale_id);


--
-- Name: customer_order_events customer_order_events_actor_user_id_command_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_events
    ADD CONSTRAINT customer_order_events_actor_user_id_command_key_key UNIQUE (actor_user_id, command_key);


--
-- Name: customer_order_events customer_order_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_events
    ADD CONSTRAINT customer_order_events_pkey PRIMARY KEY (id);


--
-- Name: customer_order_lines customer_order_lines_order_id_sequence_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_lines
    ADD CONSTRAINT customer_order_lines_order_id_sequence_key UNIQUE (order_id, sequence);


--
-- Name: customer_order_lines customer_order_lines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_lines
    ADD CONSTRAINT customer_order_lines_pkey PRIMARY KEY (id);


--
-- Name: customer_order_payments customer_order_payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_payments
    ADD CONSTRAINT customer_order_payments_pkey PRIMARY KEY (id);


--
-- Name: customer_order_pieces customer_order_pieces_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_pieces
    ADD CONSTRAINT customer_order_pieces_pkey PRIMARY KEY (id);


--
-- Name: customer_orders customer_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_pkey PRIMARY KEY (id);


--
-- Name: deck_documents deck_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deck_documents
    ADD CONSTRAINT deck_documents_pkey PRIMARY KEY (document_type, document_id);


--
-- Name: deck_revisions deck_revisions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deck_revisions
    ADD CONSTRAINT deck_revisions_pkey PRIMARY KEY (id);


--
-- Name: domains domains_hostname_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.domains
    ADD CONSTRAINT domains_hostname_key UNIQUE (hostname);


--
-- Name: domains domains_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.domains
    ADD CONSTRAINT domains_pkey PRIMARY KEY (id);


--
-- Name: downloadable_apps downloadable_apps_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.downloadable_apps
    ADD CONSTRAINT downloadable_apps_pkey PRIMARY KEY (id);


--
-- Name: downloadable_apps downloadable_apps_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.downloadable_apps
    ADD CONSTRAINT downloadable_apps_slug_key UNIQUE (slug);


--
-- Name: estimate_guidelines estimate_guidelines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estimate_guidelines
    ADD CONSTRAINT estimate_guidelines_pkey PRIMARY KEY (id);


--
-- Name: estimate_views estimate_views_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estimate_views
    ADD CONSTRAINT estimate_views_pkey PRIMARY KEY (id);


--
-- Name: estimates estimates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estimates
    ADD CONSTRAINT estimates_pkey PRIMARY KEY (id);


--
-- Name: estimates estimates_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estimates
    ADD CONSTRAINT estimates_slug_key UNIQUE (slug);


--
-- Name: faqs faqs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faqs
    ADD CONSTRAINT faqs_pkey PRIMARY KEY (id);


--
-- Name: form_leads form_leads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_leads
    ADD CONSTRAINT form_leads_pkey PRIMARY KEY (id);


--
-- Name: forms forms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forms
    ADD CONSTRAINT forms_pkey PRIMARY KEY (id);


--
-- Name: hub_access_events hub_access_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_access_events
    ADD CONSTRAINT hub_access_events_pkey PRIMARY KEY (id);


--
-- Name: hub_lives hub_lives_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_lives
    ADD CONSTRAINT hub_lives_pkey PRIMARY KEY (id);


--
-- Name: hub_lives hub_lives_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_lives
    ADD CONSTRAINT hub_lives_slug_key UNIQUE (slug);


--
-- Name: hub_participants hub_participants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_participants
    ADD CONSTRAINT hub_participants_pkey PRIMARY KEY (id);


--
-- Name: hub_registrations hub_registrations_live_participant_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_registrations
    ADD CONSTRAINT hub_registrations_live_participant_unique UNIQUE (live_id, participant_id);


--
-- Name: hub_registrations hub_registrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_registrations
    ADD CONSTRAINT hub_registrations_pkey PRIMARY KEY (id);


--
-- Name: integration_checks integration_checks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.integration_checks
    ADD CONSTRAINT integration_checks_pkey PRIMARY KEY (provider);


--
-- Name: integration_deliveries integration_deliveries_aggregate_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.integration_deliveries
    ADD CONSTRAINT integration_deliveries_aggregate_unique UNIQUE (tenant_id, provider, event_type, aggregate_type, aggregate_id);


--
-- Name: integration_deliveries integration_deliveries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.integration_deliveries
    ADD CONSTRAINT integration_deliveries_pkey PRIMARY KEY (id);


--
-- Name: integration_settings integration_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.integration_settings
    ADD CONSTRAINT integration_settings_pkey PRIMARY KEY (id);


--
-- Name: landing_page_contents landing_page_contents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.landing_page_contents
    ADD CONSTRAINT landing_page_contents_pkey PRIMARY KEY (locale);


--
-- Name: pages landing_pages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pages
    ADD CONSTRAINT landing_pages_pkey PRIMARY KEY (id);


--
-- Name: pages landing_pages_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pages
    ADD CONSTRAINT landing_pages_slug_key UNIQUE (slug);


--
-- Name: lead_customer_contacts lead_customer_contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_customer_contacts
    ADD CONSTRAINT lead_customer_contacts_pkey PRIMARY KEY (lead_id, phone);


--
-- Name: live_sessions live_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.live_sessions
    ADD CONSTRAINT live_sessions_pkey PRIMARY KEY (id);


--
-- Name: mcp_audit_logs mcp_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mcp_audit_logs
    ADD CONSTRAINT mcp_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: mcp_oauth_clients mcp_oauth_clients_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mcp_oauth_clients
    ADD CONSTRAINT mcp_oauth_clients_pkey PRIMARY KEY (id);


--
-- Name: mcp_oauth_codes mcp_oauth_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mcp_oauth_codes
    ADD CONSTRAINT mcp_oauth_codes_pkey PRIMARY KEY (id);


--
-- Name: mcp_oauth_tokens mcp_oauth_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mcp_oauth_tokens
    ADD CONSTRAINT mcp_oauth_tokens_pkey PRIMARY KEY (id);


--
-- Name: mcp_tokens mcp_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mcp_tokens
    ADD CONSTRAINT mcp_tokens_pkey PRIMARY KEY (id);


--
-- Name: notification_templates notification_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_templates
    ADD CONSTRAINT notification_templates_pkey PRIMARY KEY (id);


--
-- Name: oauth_codes oauth_codes_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_codes
    ADD CONSTRAINT oauth_codes_code_key UNIQUE (code);


--
-- Name: oauth_codes oauth_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_codes
    ADD CONSTRAINT oauth_codes_pkey PRIMARY KEY (id);


--
-- Name: organization_audit_log organization_audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_audit_log
    ADD CONSTRAINT organization_audit_log_pkey PRIMARY KEY (id);


--
-- Name: organization_links organization_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_links
    ADD CONSTRAINT organization_links_pkey PRIMARY KEY (producer_id, seller_id);


--
-- Name: organization_memberships organization_memberships_org_rep_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_memberships
    ADD CONSTRAINT organization_memberships_org_rep_unique UNIQUE (organization_id, rep_id);


--
-- Name: organization_memberships organization_memberships_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_memberships
    ADD CONSTRAINT organization_memberships_pkey PRIMARY KEY (id);


--
-- Name: organizations organizations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);


--
-- Name: organizations organizations_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_slug_key UNIQUE (slug);


--
-- Name: portfolio_services portfolio_services_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.portfolio_services
    ADD CONSTRAINT portfolio_services_pkey PRIMARY KEY (id);


--
-- Name: portfolio_services portfolio_services_slug_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.portfolio_services
    ADD CONSTRAINT portfolio_services_slug_unique UNIQUE (slug);


--
-- Name: presentation_views presentation_views_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.presentation_views
    ADD CONSTRAINT presentation_views_pkey PRIMARY KEY (id);


--
-- Name: presentations presentations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.presentations
    ADD CONSTRAINT presentations_pkey PRIMARY KEY (id);


--
-- Name: presentations presentations_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.presentations
    ADD CONSTRAINT presentations_slug_key UNIQUE (slug);


--
-- Name: print_job_files print_job_files_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_job_files
    ADD CONSTRAINT print_job_files_pkey PRIMARY KEY (id);


--
-- Name: print_jobs print_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_jobs
    ADD CONSTRAINT print_jobs_pkey PRIMARY KEY (id);


--
-- Name: print_model_versions print_model_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_model_versions
    ADD CONSTRAINT print_model_versions_pkey PRIMARY KEY (id);


--
-- Name: print_models print_models_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_models
    ADD CONSTRAINT print_models_pkey PRIMARY KEY (id);


--
-- Name: print_part_movements print_part_movements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_part_movements
    ADD CONSTRAINT print_part_movements_pkey PRIMARY KEY (id);


--
-- Name: print_requests print_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_requests
    ADD CONSTRAINT print_requests_pkey PRIMARY KEY (id);


--
-- Name: prospecting_candidates prospecting_candidates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_candidates
    ADD CONSTRAINT prospecting_candidates_pkey PRIMARY KEY (id);


--
-- Name: prospecting_jobs prospecting_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_jobs
    ADD CONSTRAINT prospecting_jobs_pkey PRIMARY KEY (id);


--
-- Name: prospecting_route_stops prospecting_route_stops_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_route_stops
    ADD CONSTRAINT prospecting_route_stops_pkey PRIMARY KEY (id);


--
-- Name: prospecting_route_stops prospecting_route_stops_position_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_route_stops
    ADD CONSTRAINT prospecting_route_stops_position_unique UNIQUE (route_id, "position");


--
-- Name: prospecting_routes prospecting_routes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_routes
    ADD CONSTRAINT prospecting_routes_pkey PRIMARY KEY (id);


--
-- Name: prospecting_runs prospecting_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_runs
    ADD CONSTRAINT prospecting_runs_pkey PRIMARY KEY (id);


--
-- Name: redirects redirects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.redirects
    ADD CONSTRAINT redirects_pkey PRIMARY KEY (id);


--
-- Name: redirects redirects_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.redirects
    ADD CONSTRAINT redirects_slug_key UNIQUE (slug);


--
-- Name: resend_settings resend_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resend_settings
    ADD CONSTRAINT resend_settings_pkey PRIMARY KEY (id);


--
-- Name: sales_lead_contacts sales_account_contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_lead_contacts
    ADD CONSTRAINT sales_account_contacts_pkey PRIMARY KEY (id);


--
-- Name: sales_lead_locations sales_account_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_lead_locations
    ADD CONSTRAINT sales_account_locations_pkey PRIMARY KEY (id);


--
-- Name: sales_leads sales_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_leads
    ADD CONSTRAINT sales_accounts_pkey PRIMARY KEY (id);


--
-- Name: sales_app_settings sales_app_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_app_settings
    ADD CONSTRAINT sales_app_settings_pkey PRIMARY KEY (id);


--
-- Name: sales_consignment_movements sales_consignment_movements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignment_movements
    ADD CONSTRAINT sales_consignment_movements_pkey PRIMARY KEY (id);


--
-- Name: sales_consignments sales_consignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignments
    ADD CONSTRAINT sales_consignments_pkey PRIMARY KEY (id);


--
-- Name: sales_opportunities_local sales_opportunities_local_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_opportunities_local
    ADD CONSTRAINT sales_opportunities_local_pkey PRIMARY KEY (id);


--
-- Name: sales_product_price_tiers sales_product_price_tiers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_product_price_tiers
    ADD CONSTRAINT sales_product_price_tiers_pkey PRIMARY KEY (id);


--
-- Name: sales_product_price_tiers sales_product_price_tiers_unique_qty; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_product_price_tiers
    ADD CONSTRAINT sales_product_price_tiers_unique_qty UNIQUE (product_id, min_quantity);


--
-- Name: sales_products sales_products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_products
    ADD CONSTRAINT sales_products_pkey PRIMARY KEY (id);


--
-- Name: sales_products sales_products_sku_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_products
    ADD CONSTRAINT sales_products_sku_key UNIQUE (sku);


--
-- Name: sales_push_subscriptions sales_push_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_push_subscriptions
    ADD CONSTRAINT sales_push_subscriptions_pkey PRIMARY KEY (id);


--
-- Name: sales_reps sales_reps_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_reps
    ADD CONSTRAINT sales_reps_pkey PRIMARY KEY (id);


--
-- Name: sales_reps sales_reps_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_reps
    ADD CONSTRAINT sales_reps_user_id_key UNIQUE (user_id);


--
-- Name: sales_sale_items sales_sale_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sale_items
    ADD CONSTRAINT sales_sale_items_pkey PRIMARY KEY (id);


--
-- Name: sales_sale_tags sales_sale_tags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sale_tags
    ADD CONSTRAINT sales_sale_tags_pkey PRIMARY KEY (id);


--
-- Name: sales_sales sales_sales_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sales
    ADD CONSTRAINT sales_sales_pkey PRIMARY KEY (id);


--
-- Name: sales_sync_events sales_sync_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sync_events
    ADD CONSTRAINT sales_sync_events_pkey PRIMARY KEY (id);


--
-- Name: sales_tasks sales_tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_tasks
    ADD CONSTRAINT sales_tasks_pkey PRIMARY KEY (id);


--
-- Name: sales_visit_actions sales_visit_actions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visit_actions
    ADD CONSTRAINT sales_visit_actions_pkey PRIMARY KEY (id);


--
-- Name: sales_visit_notes sales_visit_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visit_notes
    ADD CONSTRAINT sales_visit_notes_pkey PRIMARY KEY (id);


--
-- Name: sales_visit_notes sales_visit_notes_visit_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visit_notes
    ADD CONSTRAINT sales_visit_notes_visit_id_key UNIQUE (visit_id);


--
-- Name: sales_visits sales_visits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visits
    ADD CONSTRAINT sales_visits_pkey PRIMARY KEY (id);


--
-- Name: service_areas service_areas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_areas
    ADD CONSTRAINT service_areas_pkey PRIMARY KEY (id);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (sid);


--
-- Name: system_events system_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_events
    ADD CONSTRAINT system_events_pkey PRIMARY KEY (id);


--
-- Name: system_heartbeats system_heartbeats_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_heartbeats
    ADD CONSTRAINT system_heartbeats_pkey PRIMARY KEY (id);


--
-- Name: tag_acquisition_lines tag_acquisition_lines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_acquisition_lines
    ADD CONSTRAINT tag_acquisition_lines_pkey PRIMARY KEY (id);


--
-- Name: tag_acquisition_units tag_acquisition_units_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_acquisition_units
    ADD CONSTRAINT tag_acquisition_units_pkey PRIMARY KEY (id);


--
-- Name: tag_acquisitions tag_acquisitions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_acquisitions
    ADD CONSTRAINT tag_acquisitions_pkey PRIMARY KEY (id);


--
-- Name: tag_batches tag_batches_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_batches
    ADD CONSTRAINT tag_batches_pkey PRIMARY KEY (id);


--
-- Name: tag_destination_history tag_destination_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_destination_history
    ADD CONSTRAINT tag_destination_history_pkey PRIMARY KEY (id);


--
-- Name: tag_direct_writes tag_direct_writes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_direct_writes
    ADD CONSTRAINT tag_direct_writes_pkey PRIMARY KEY (id);


--
-- Name: tag_events tag_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_events
    ADD CONSTRAINT tag_events_pkey PRIMARY KEY (id);


--
-- Name: tag_journey_entries tag_journey_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_journey_entries
    ADD CONSTRAINT tag_journey_entries_pkey PRIMARY KEY (id);


--
-- Name: tag_kit_items tag_kit_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_kit_items
    ADD CONSTRAINT tag_kit_items_pkey PRIMARY KEY (kit_id, public_code);


--
-- Name: tag_kits tag_kits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_kits
    ADD CONSTRAINT tag_kits_pkey PRIMARY KEY (id);


--
-- Name: tag_plans tag_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_plans
    ADD CONSTRAINT tag_plans_pkey PRIMARY KEY (id);


--
-- Name: tag_provisioning_devices tag_provisioning_devices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_provisioning_devices
    ADD CONSTRAINT tag_provisioning_devices_pkey PRIMARY KEY (id);


--
-- Name: tag_provisioning_events tag_provisioning_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_provisioning_events
    ADD CONSTRAINT tag_provisioning_events_pkey PRIMARY KEY (id);


--
-- Name: tag_provisioning_jobs tag_provisioning_jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_provisioning_jobs
    ADD CONSTRAINT tag_provisioning_jobs_pkey PRIMARY KEY (id);


--
-- Name: tag_showcase_items tag_showcase_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_showcase_items
    ADD CONSTRAINT tag_showcase_items_pkey PRIMARY KEY (id);


--
-- Name: tag_stock_movements tag_stock_movements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_stock_movements
    ADD CONSTRAINT tag_stock_movements_pkey PRIMARY KEY (id);


--
-- Name: tags tags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_pkey PRIMARY KEY (id);


--
-- Name: telegram_settings telegram_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.telegram_settings
    ADD CONSTRAINT telegram_settings_pkey PRIMARY KEY (id);


--
-- Name: tenants tenants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_pkey PRIMARY KEY (id);


--
-- Name: tenants tenants_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_slug_key UNIQUE (slug);


--
-- Name: translations translations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.translations
    ADD CONSTRAINT translations_pkey PRIMARY KEY (id);


--
-- Name: twilio_settings twilio_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.twilio_settings
    ADD CONSTRAINT twilio_settings_pkey PRIMARY KEY (id);


--
-- Name: user_tenants user_tenants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_tenants
    ADD CONSTRAINT user_tenants_pkey PRIMARY KEY (user_id, tenant_id);


--
-- Name: users users_email_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_unique UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: vcards vcards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vcards
    ADD CONSTRAINT vcards_pkey PRIMARY KEY (id);


--
-- Name: vcards vcards_username_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vcards
    ADD CONSTRAINT vcards_username_unique UNIQUE (username);


--
-- Name: visitor_sessions visitor_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitor_sessions
    ADD CONSTRAINT visitor_sessions_pkey PRIMARY KEY (id);


--
-- Name: whiteboards whiteboards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whiteboards
    ADD CONSTRAINT whiteboards_pkey PRIMARY KEY (id);


--
-- Name: whiteboards whiteboards_slug_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.whiteboards
    ADD CONSTRAINT whiteboards_slug_key UNIQUE (slug);


--
-- Name: xphere_integrations xphere_integrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.xphere_integrations
    ADD CONSTRAINT xphere_integrations_pkey PRIMARY KEY (id);


--
-- Name: xphere_settings xphere_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.xphere_settings
    ADD CONSTRAINT xphere_settings_pkey PRIMARY KEY (id);


--
-- Name: IDX_session_expire; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_session_expire" ON public.sessions USING btree (expire);


--
-- Name: ai_generation_logs_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ai_generation_logs_created_idx ON public.ai_generation_logs USING btree (created_at);


--
-- Name: analytics_event_hits_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX analytics_event_hits_created_at_idx ON public.analytics_event_hits USING btree (created_at);


--
-- Name: analytics_event_hits_event_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX analytics_event_hits_event_name_idx ON public.analytics_event_hits USING btree (event_name);


--
-- Name: analytics_event_hits_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX analytics_event_hits_tenant_id_idx ON public.analytics_event_hits USING btree (tenant_id);


--
-- Name: attribution_conversions_conversion_type_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX attribution_conversions_conversion_type_idx ON public.attribution_conversions USING btree (conversion_type);


--
-- Name: attribution_conversions_converted_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX attribution_conversions_converted_at_idx ON public.attribution_conversions USING btree (converted_at);


--
-- Name: attribution_conversions_lead_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX attribution_conversions_lead_id_idx ON public.attribution_conversions USING btree (lead_id);


--
-- Name: attribution_conversions_lead_type_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX attribution_conversions_lead_type_unique ON public.attribution_conversions USING btree (lead_id, conversion_type);


--
-- Name: attribution_conversions_visitor_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX attribution_conversions_visitor_id_idx ON public.attribution_conversions USING btree (visitor_id);


--
-- Name: auth_access_requests_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX auth_access_requests_status_idx ON public.auth_access_requests USING btree (status, submitted_at);


--
-- Name: auth_google_identities_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX auth_google_identities_user ON public.auth_google_identities USING btree (user_id);


--
-- Name: auth_phone_codes_phone_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX auth_phone_codes_phone_idx ON public.auth_phone_codes USING btree (phone, created_at);


--
-- Name: blog_generation_jobs_started_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX blog_generation_jobs_started_at_idx ON public.blog_generation_jobs USING btree (started_at DESC);


--
-- Name: blog_generation_jobs_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX blog_generation_jobs_status_idx ON public.blog_generation_jobs USING btree (status);


--
-- Name: blog_post_feedback_signal_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX blog_post_feedback_signal_created_idx ON public.blog_post_feedback USING btree (signal, created_at);


--
-- Name: blog_posts_status_published_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX blog_posts_status_published_at_idx ON public.blog_posts USING btree (status, published_at DESC);


--
-- Name: blog_posts_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX blog_posts_tenant_id_idx ON public.blog_posts USING btree (tenant_id);


--
-- Name: blog_posts_tenant_slug_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX blog_posts_tenant_slug_unique ON public.blog_posts USING btree (tenant_id, slug);


--
-- Name: blog_rss_items_source_id_guid_uniq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX blog_rss_items_source_id_guid_uniq ON public.blog_rss_items USING btree (source_id, guid);


--
-- Name: blog_rss_items_source_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX blog_rss_items_source_id_status_idx ON public.blog_rss_items USING btree (source_id, status);


--
-- Name: blog_rss_sources_enabled_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX blog_rss_sources_enabled_idx ON public.blog_rss_sources USING btree (enabled);


--
-- Name: blog_settings_updated_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX blog_settings_updated_at_idx ON public.blog_settings USING btree (updated_at DESC);


--
-- Name: boards_updated_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX boards_updated_at_idx ON public.boards USING btree (updated_at DESC);


--
-- Name: bookings_review_request_scheduled_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX bookings_review_request_scheduled_at_idx ON public.bookings USING btree (review_request_scheduled_at);


--
-- Name: bookings_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX bookings_status_idx ON public.bookings USING btree (status);


--
-- Name: bookings_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX bookings_tenant_id_idx ON public.bookings USING btree (tenant_id);


--
-- Name: chat_integrations_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX chat_integrations_tenant_id_idx ON public.chat_integrations USING btree (tenant_id);


--
-- Name: chat_settings_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX chat_settings_tenant_id_idx ON public.chat_settings USING btree (tenant_id);


--
-- Name: company_settings_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX company_settings_tenant_id_idx ON public.company_settings USING btree (tenant_id);


--
-- Name: content_revisions_entity_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX content_revisions_entity_idx ON public.content_revisions USING btree (entity, entity_id, created_at DESC);


--
-- Name: contract_events_contract_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX contract_events_contract_idx ON public.contract_events USING btree (contract_id);


--
-- Name: contracts_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX contracts_created_at_idx ON public.contracts USING btree (created_at DESC);


--
-- Name: conversation_messages_conversation_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conversation_messages_conversation_created_idx ON public.conversation_messages USING btree (conversation_id, created_at);


--
-- Name: conversation_messages_conversation_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conversation_messages_conversation_idx ON public.conversation_messages USING btree (conversation_id);


--
-- Name: conversation_messages_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conversation_messages_tenant_id_idx ON public.conversation_messages USING btree (tenant_id);


--
-- Name: conversations_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX conversations_tenant_id_idx ON public.conversations USING btree (tenant_id);


--
-- Name: customer_order_artwork_one_approved; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX customer_order_artwork_one_approved ON public.customer_order_artwork USING btree (line_id) WHERE (status = 'approved'::text);


--
-- Name: customer_order_deliveries_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_order_deliveries_order_idx ON public.customer_order_deliveries USING btree (order_id);


--
-- Name: customer_order_events_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_order_events_order_idx ON public.customer_order_events USING btree (order_id, created_at);


--
-- Name: customer_order_lines_producer_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_order_lines_producer_idx ON public.customer_order_lines USING btree (producer_organization_id, order_id);


--
-- Name: customer_order_payments_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_order_payments_order_idx ON public.customer_order_payments USING btree (order_id, created_at);


--
-- Name: customer_order_pieces_line_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_order_pieces_line_idx ON public.customer_order_pieces USING btree (line_id, state);


--
-- Name: customer_order_pieces_one_allocation; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX customer_order_pieces_one_allocation ON public.customer_order_pieces USING btree (tag_id) WHERE (state = 'allocated'::text);


--
-- Name: customer_orders_lead_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_orders_lead_idx ON public.customer_orders USING btree (lead_id, created_at DESC);


--
-- Name: customer_orders_opportunity_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX customer_orders_opportunity_unique ON public.customer_orders USING btree (opportunity_id) WHERE (opportunity_id IS NOT NULL);


--
-- Name: customer_orders_organization_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_orders_organization_idx ON public.customer_orders USING btree (organization_id, status, created_at DESC);


--
-- Name: customer_orders_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_orders_rep_idx ON public.customer_orders USING btree (rep_id, status, created_at DESC);


--
-- Name: deck_revisions_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX deck_revisions_created_at_idx ON public.deck_revisions USING btree (created_at DESC);


--
-- Name: deck_revisions_document_revision_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX deck_revisions_document_revision_idx ON public.deck_revisions USING btree (document_type, document_id, revision);


--
-- Name: domains_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX domains_tenant_id_idx ON public.domains USING btree (tenant_id);


--
-- Name: estimate_views_estimate_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX estimate_views_estimate_id_idx ON public.estimate_views USING btree (estimate_id);


--
-- Name: estimate_views_viewed_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX estimate_views_viewed_at_idx ON public.estimate_views USING btree (viewed_at DESC);


--
-- Name: estimates_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX estimates_created_at_idx ON public.estimates USING btree (created_at DESC);


--
-- Name: estimates_slug_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX estimates_slug_idx ON public.estimates USING btree (slug);


--
-- Name: faqs_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX faqs_tenant_id_idx ON public.faqs USING btree (tenant_id);


--
-- Name: form_leads_classificacao_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX form_leads_classificacao_idx ON public.form_leads USING btree (classificacao);


--
-- Name: form_leads_conversation_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX form_leads_conversation_idx ON public.form_leads USING btree (conversation_id);


--
-- Name: form_leads_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX form_leads_created_at_idx ON public.form_leads USING btree (created_at);


--
-- Name: form_leads_email_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX form_leads_email_idx ON public.form_leads USING btree (email);


--
-- Name: form_leads_form_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX form_leads_form_id_idx ON public.form_leads USING btree (form_id);


--
-- Name: form_leads_session_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX form_leads_session_idx ON public.form_leads USING btree (session_id);


--
-- Name: form_leads_source_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX form_leads_source_idx ON public.form_leads USING btree (source);


--
-- Name: form_leads_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX form_leads_status_idx ON public.form_leads USING btree (status);


--
-- Name: form_leads_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX form_leads_tenant_id_idx ON public.form_leads USING btree (tenant_id);


--
-- Name: form_leads_visitor_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX form_leads_visitor_id_idx ON public.form_leads USING btree (visitor_id);


--
-- Name: forms_is_active_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX forms_is_active_idx ON public.forms USING btree (is_active);


--
-- Name: forms_is_default_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX forms_is_default_idx ON public.forms USING btree (is_default);


--
-- Name: forms_single_default_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX forms_single_default_idx ON public.forms USING btree (is_default) WHERE (is_default = true);


--
-- Name: forms_slug_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX forms_slug_idx ON public.forms USING btree (slug);


--
-- Name: hub_access_events_live_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hub_access_events_live_id_created_at_idx ON public.hub_access_events USING btree (live_id, created_at DESC);


--
-- Name: hub_access_events_participant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hub_access_events_participant_id_idx ON public.hub_access_events USING btree (participant_id);


--
-- Name: hub_access_events_registration_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hub_access_events_registration_id_idx ON public.hub_access_events USING btree (registration_id);


--
-- Name: hub_lives_status_starts_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hub_lives_status_starts_at_idx ON public.hub_lives USING btree (status, starts_at DESC);


--
-- Name: hub_participants_email_normalized_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hub_participants_email_normalized_idx ON public.hub_participants USING btree (email_normalized);


--
-- Name: hub_participants_ghl_contact_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hub_participants_ghl_contact_id_idx ON public.hub_participants USING btree (ghl_contact_id);


--
-- Name: hub_participants_phone_normalized_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hub_participants_phone_normalized_idx ON public.hub_participants USING btree (phone_normalized);


--
-- Name: hub_registrations_live_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hub_registrations_live_id_idx ON public.hub_registrations USING btree (live_id);


--
-- Name: hub_registrations_participant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX hub_registrations_participant_id_idx ON public.hub_registrations USING btree (participant_id);


--
-- Name: idx_oauth_codes_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_codes_code ON public.oauth_codes USING btree (code);


--
-- Name: idx_oauth_codes_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_oauth_codes_expires_at ON public.oauth_codes USING btree (expires_at);


--
-- Name: idx_portfolio_services_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_portfolio_services_active ON public.portfolio_services USING btree (is_active);


--
-- Name: idx_portfolio_services_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_portfolio_services_order ON public.portfolio_services USING btree ("order");


--
-- Name: idx_portfolio_services_slug; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_portfolio_services_slug ON public.portfolio_services USING btree (slug);


--
-- Name: integration_deliveries_due_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX integration_deliveries_due_idx ON public.integration_deliveries USING btree (status, next_attempt_at);


--
-- Name: integration_deliveries_tenant_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX integration_deliveries_tenant_idx ON public.integration_deliveries USING btree (tenant_id, created_at DESC);


--
-- Name: integration_settings_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX integration_settings_tenant_id_idx ON public.integration_settings USING btree (tenant_id);


--
-- Name: lead_customer_contacts_phone_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX lead_customer_contacts_phone_idx ON public.lead_customer_contacts USING btree (phone);


--
-- Name: live_sessions_expires_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX live_sessions_expires_idx ON public.live_sessions USING btree (expires_at);


--
-- Name: mcp_audit_logs_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX mcp_audit_logs_created_at_idx ON public.mcp_audit_logs USING btree (created_at DESC);


--
-- Name: mcp_audit_logs_token_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX mcp_audit_logs_token_id_idx ON public.mcp_audit_logs USING btree (token_id);


--
-- Name: mcp_oauth_clients_client_id_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX mcp_oauth_clients_client_id_unique ON public.mcp_oauth_clients USING btree (client_id);


--
-- Name: mcp_oauth_codes_code_hash_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX mcp_oauth_codes_code_hash_unique ON public.mcp_oauth_codes USING btree (code_hash);


--
-- Name: mcp_oauth_codes_expires_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX mcp_oauth_codes_expires_idx ON public.mcp_oauth_codes USING btree (expires_at);


--
-- Name: mcp_oauth_tokens_client_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX mcp_oauth_tokens_client_user_idx ON public.mcp_oauth_tokens USING btree (client_id, user_id);


--
-- Name: mcp_oauth_tokens_expires_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX mcp_oauth_tokens_expires_idx ON public.mcp_oauth_tokens USING btree (expires_at);


--
-- Name: mcp_oauth_tokens_token_hash_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX mcp_oauth_tokens_token_hash_unique ON public.mcp_oauth_tokens USING btree (token_hash);


--
-- Name: mcp_tokens_token_hash_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX mcp_tokens_token_hash_unique ON public.mcp_tokens USING btree (token_hash);


--
-- Name: notification_templates_event_key_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notification_templates_event_key_idx ON public.notification_templates USING btree (event_key);


--
-- Name: organization_audit_log_org_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX organization_audit_log_org_idx ON public.organization_audit_log USING btree (organization_id, created_at DESC);


--
-- Name: organization_links_seller_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX organization_links_seller_idx ON public.organization_links USING btree (seller_id);


--
-- Name: organization_memberships_org_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX organization_memberships_org_idx ON public.organization_memberships USING btree (organization_id, is_active);


--
-- Name: organization_memberships_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX organization_memberships_rep_idx ON public.organization_memberships USING btree (rep_id, is_active);


--
-- Name: organizations_active_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX organizations_active_idx ON public.organizations USING btree (is_active, name);


--
-- Name: pages_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX pages_created_at_idx ON public.pages USING btree (created_at DESC);


--
-- Name: pages_is_active_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX pages_is_active_idx ON public.pages USING btree (is_active);


--
-- Name: presentation_views_presentation_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX presentation_views_presentation_id_idx ON public.presentation_views USING btree (presentation_id);


--
-- Name: presentation_views_viewed_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX presentation_views_viewed_at_idx ON public.presentation_views USING btree (viewed_at DESC);


--
-- Name: presentations_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX presentations_created_at_idx ON public.presentations USING btree (created_at DESC);


--
-- Name: presentations_slug_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX presentations_slug_idx ON public.presentations USING btree (slug);


--
-- Name: print_job_files_job_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX print_job_files_job_idx ON public.print_job_files USING btree (job_id, created_at);


--
-- Name: print_jobs_batch_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX print_jobs_batch_unique ON public.print_jobs USING btree (batch_id) WHERE ((batch_id IS NOT NULL) AND (status <> ALL (ARRAY['failed'::text, 'cancelled'::text])));


--
-- Name: print_jobs_model_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX print_jobs_model_idx ON public.print_jobs USING btree (model_id, created_at);


--
-- Name: print_jobs_organization_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX print_jobs_organization_idx ON public.print_jobs USING btree (organization_id, status, created_at);


--
-- Name: print_jobs_request_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX print_jobs_request_idx ON public.print_jobs USING btree (request_id, plate_number);


--
-- Name: print_jobs_send_queue_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX print_jobs_send_queue_idx ON public.print_jobs USING btree (send_requested_at) WHERE ((send_requested_at IS NOT NULL) AND (sent_at IS NULL));


--
-- Name: print_jobs_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX print_jobs_status_idx ON public.print_jobs USING btree (status, created_at);


--
-- Name: print_model_versions_current_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX print_model_versions_current_unique ON public.print_model_versions USING btree (model_id) WHERE (status = 'current'::text);


--
-- Name: print_model_versions_number_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX print_model_versions_number_unique ON public.print_model_versions USING btree (model_id, version);


--
-- Name: print_models_slug_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX print_models_slug_unique ON public.print_models USING btree (slug);


--
-- Name: print_part_movements_model_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX print_part_movements_model_idx ON public.print_part_movements USING btree (model_id, created_at);


--
-- Name: print_requests_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX print_requests_created_idx ON public.print_requests USING btree (created_at);


--
-- Name: print_requests_customer_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX print_requests_customer_order_idx ON public.print_requests USING btree (customer_order_line_id) WHERE (customer_order_line_id IS NOT NULL);


--
-- Name: print_requests_organization_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX print_requests_organization_idx ON public.print_requests USING btree (organization_id, created_at);


--
-- Name: print_requests_replaces_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX print_requests_replaces_idx ON public.print_requests USING btree (replaces_job_id) WHERE (replaces_job_id IS NOT NULL);


--
-- Name: prospecting_candidates_job_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prospecting_candidates_job_idx ON public.prospecting_candidates USING btree (job_id, status);


--
-- Name: prospecting_candidates_job_source_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX prospecting_candidates_job_source_unique ON public.prospecting_candidates USING btree (job_id, source_id) WHERE (source_id IS NOT NULL);


--
-- Name: prospecting_candidates_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prospecting_candidates_rep_idx ON public.prospecting_candidates USING btree (rep_id, status);


--
-- Name: prospecting_jobs_rep_idempotency_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX prospecting_jobs_rep_idempotency_unique ON public.prospecting_jobs USING btree (rep_id, idempotency_key) WHERE (idempotency_key IS NOT NULL);


--
-- Name: prospecting_jobs_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prospecting_jobs_rep_idx ON public.prospecting_jobs USING btree (rep_id, created_at);


--
-- Name: prospecting_jobs_route_planning_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prospecting_jobs_route_planning_idx ON public.prospecting_jobs USING btree (status, route_planning_status, completed_at);


--
-- Name: prospecting_jobs_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prospecting_jobs_status_idx ON public.prospecting_jobs USING btree (status);


--
-- Name: prospecting_route_stops_route_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prospecting_route_stops_route_status_idx ON public.prospecting_route_stops USING btree (route_id, status);


--
-- Name: prospecting_routes_rep_date_active_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX prospecting_routes_rep_date_active_unique ON public.prospecting_routes USING btree (rep_id, route_date) WHERE (status = ANY (ARRAY['draft'::public.prospecting_route_status, 'published'::public.prospecting_route_status, 'in_progress'::public.prospecting_route_status]));


--
-- Name: prospecting_routes_rep_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prospecting_routes_rep_date_idx ON public.prospecting_routes USING btree (rep_id, route_date);


--
-- Name: prospecting_routes_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prospecting_routes_status_idx ON public.prospecting_routes USING btree (status);


--
-- Name: prospecting_runs_engine_job_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX prospecting_runs_engine_job_unique ON public.prospecting_runs USING btree (engine_job_id) WHERE (engine_job_id IS NOT NULL);


--
-- Name: prospecting_runs_job_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prospecting_runs_job_idx ON public.prospecting_runs USING btree (job_id, created_at);


--
-- Name: prospecting_runs_job_niche_area_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX prospecting_runs_job_niche_area_unique ON public.prospecting_runs USING btree (job_id, niche, location);


--
-- Name: prospecting_runs_queue_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prospecting_runs_queue_idx ON public.prospecting_runs USING btree (status, created_at);


--
-- Name: prospecting_runs_single_active_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX prospecting_runs_single_active_unique ON public.prospecting_runs USING btree ((true)) WHERE (status = ANY (ARRAY['starting'::public.prospecting_run_status, 'running'::public.prospecting_run_status]));


--
-- Name: sales_consignment_movements_consignment_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_consignment_movements_consignment_idx ON public.sales_consignment_movements USING btree (consignment_id, occurred_at);


--
-- Name: sales_consignments_active_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_consignments_active_unique ON public.sales_consignments USING btree (lead_id, product_id) WHERE (status = 'active'::public.sales_consignment_status);


--
-- Name: sales_consignments_due_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_consignments_due_idx ON public.sales_consignments USING btree (next_visit_due_at) WHERE (status = 'active'::public.sales_consignment_status);


--
-- Name: sales_consignments_lead_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_consignments_lead_idx ON public.sales_consignments USING btree (lead_id);


--
-- Name: sales_consignments_organization_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_consignments_organization_idx ON public.sales_consignments USING btree (organization_id, updated_at DESC);


--
-- Name: sales_consignments_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_consignments_rep_idx ON public.sales_consignments USING btree (rep_id);


--
-- Name: sales_lead_contacts_lead_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_lead_contacts_lead_idx ON public.sales_lead_contacts USING btree (lead_id);


--
-- Name: sales_lead_locations_lead_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_lead_locations_lead_idx ON public.sales_lead_locations USING btree (lead_id);


--
-- Name: sales_leads_google_place_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_leads_google_place_idx ON public.sales_leads USING btree (google_place_id);


--
-- Name: sales_leads_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_leads_name_idx ON public.sales_leads USING btree (name);


--
-- Name: sales_leads_org_google_place_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_leads_org_google_place_unique ON public.sales_leads USING btree (organization_id, google_place_id) WHERE (google_place_id IS NOT NULL);


--
-- Name: sales_leads_organization_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_leads_organization_idx ON public.sales_leads USING btree (organization_id, updated_at DESC);


--
-- Name: sales_leads_owner_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_leads_owner_idx ON public.sales_leads USING btree (owner_rep_id);


--
-- Name: sales_leads_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_leads_status_idx ON public.sales_leads USING btree (status);


--
-- Name: sales_leads_xphere_ref_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_leads_xphere_ref_unique ON public.sales_leads USING btree (xphere_ref) WHERE (xphere_ref IS NOT NULL);


--
-- Name: sales_opportunities_lead_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_opportunities_lead_idx ON public.sales_opportunities_local USING btree (lead_id);


--
-- Name: sales_opportunities_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_opportunities_rep_idx ON public.sales_opportunities_local USING btree (rep_id);


--
-- Name: sales_opportunities_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_opportunities_status_idx ON public.sales_opportunities_local USING btree (status);


--
-- Name: sales_push_subscriptions_endpoint_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_push_subscriptions_endpoint_unique ON public.sales_push_subscriptions USING btree (endpoint);


--
-- Name: sales_push_subscriptions_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_push_subscriptions_rep_idx ON public.sales_push_subscriptions USING btree (rep_id);


--
-- Name: sales_reps_role_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_reps_role_idx ON public.sales_reps USING btree (role);


--
-- Name: sales_reps_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_reps_user_id_idx ON public.sales_reps USING btree (user_id);


--
-- Name: sales_reps_wholesale_code_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_reps_wholesale_code_unique ON public.sales_reps USING btree (wholesale_code) WHERE (wholesale_code IS NOT NULL);


--
-- Name: sales_sale_items_product_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sale_items_product_idx ON public.sales_sale_items USING btree (product_id);


--
-- Name: sales_sale_items_sale_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sale_items_sale_idx ON public.sales_sale_items USING btree (sale_id);


--
-- Name: sales_sale_tags_one_active_per_tag; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_sale_tags_one_active_per_tag ON public.sales_sale_tags USING btree (tag_id) WHERE (status = 'active'::text);


--
-- Name: sales_sale_tags_sale_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sale_tags_sale_idx ON public.sales_sale_tags USING btree (sale_id);


--
-- Name: sales_sale_tags_tag_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sale_tags_tag_idx ON public.sales_sale_tags USING btree (tag_id, sold_at);


--
-- Name: sales_sales_lead_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sales_lead_idx ON public.sales_sales USING btree (lead_id);


--
-- Name: sales_sales_organization_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sales_organization_idx ON public.sales_sales USING btree (organization_id, sold_at DESC);


--
-- Name: sales_sales_rep_idempotency_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_sales_rep_idempotency_unique ON public.sales_sales USING btree (rep_id, idempotency_key) WHERE (idempotency_key IS NOT NULL);


--
-- Name: sales_sales_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sales_rep_idx ON public.sales_sales USING btree (rep_id);


--
-- Name: sales_sales_sold_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sales_sold_at_idx ON public.sales_sales USING btree (sold_at);


--
-- Name: sales_sales_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sales_status_idx ON public.sales_sales USING btree (status);


--
-- Name: sales_sales_visit_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sales_visit_idx ON public.sales_sales USING btree (visit_id);


--
-- Name: sales_sync_events_entity_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sync_events_entity_idx ON public.sales_sync_events USING btree (entity_type, entity_id);


--
-- Name: sales_sync_events_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sync_events_status_idx ON public.sales_sync_events USING btree (status);


--
-- Name: sales_tasks_lead_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_tasks_lead_status_idx ON public.sales_tasks USING btree (lead_id, status);


--
-- Name: sales_tasks_opportunity_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_tasks_opportunity_status_idx ON public.sales_tasks USING btree (opportunity_id, status);


--
-- Name: sales_tasks_order_ready_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_tasks_order_ready_unique ON public.sales_tasks USING btree (customer_order_id) WHERE (customer_order_id IS NOT NULL);


--
-- Name: sales_tasks_org_rep_status_due_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_tasks_org_rep_status_due_idx ON public.sales_tasks USING btree (organization_id, rep_id, status, due_at);


--
-- Name: sales_tasks_org_source_idempotency_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_tasks_org_source_idempotency_unique ON public.sales_tasks USING btree (organization_id, source, idempotency_key) WHERE (idempotency_key IS NOT NULL);


--
-- Name: sales_tasks_org_status_due_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_tasks_org_status_due_idx ON public.sales_tasks USING btree (organization_id, status, due_at);


--
-- Name: sales_tasks_org_xphere_task_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_tasks_org_xphere_task_unique ON public.sales_tasks USING btree (organization_id, xphere_task_id) WHERE (xphere_task_id IS NOT NULL);


--
-- Name: sales_tasks_rep_idempotency_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sales_tasks_rep_idempotency_unique ON public.sales_tasks USING btree (rep_id, idempotency_key) WHERE (idempotency_key IS NOT NULL);


--
-- Name: sales_tasks_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_tasks_rep_idx ON public.sales_tasks USING btree (rep_id);


--
-- Name: sales_tasks_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_tasks_status_idx ON public.sales_tasks USING btree (status);


--
-- Name: sales_visit_actions_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_visit_actions_status_idx ON public.sales_visit_actions USING btree (status);


--
-- Name: sales_visit_actions_visit_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_visit_actions_visit_idx ON public.sales_visit_actions USING btree (visit_id);


--
-- Name: sales_visits_lead_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_visits_lead_idx ON public.sales_visits USING btree (lead_id);


--
-- Name: sales_visits_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_visits_rep_idx ON public.sales_visits USING btree (rep_id);


--
-- Name: sales_visits_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_visits_status_idx ON public.sales_visits USING btree (status);


--
-- Name: sales_visits_timeout_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_visits_timeout_idx ON public.sales_visits USING btree (checked_in_at) WHERE (status = 'in_progress'::public.sales_visit_status);


--
-- Name: service_areas_is_active_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX service_areas_is_active_idx ON public.service_areas USING btree (is_active);


--
-- Name: service_areas_slug_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX service_areas_slug_idx ON public.service_areas USING btree (slug);


--
-- Name: service_areas_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX service_areas_tenant_id_idx ON public.service_areas USING btree (tenant_id);


--
-- Name: service_areas_tenant_slug_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX service_areas_tenant_slug_unique ON public.service_areas USING btree (tenant_id, slug);


--
-- Name: system_events_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX system_events_created_at_idx ON public.system_events USING btree (created_at DESC);


--
-- Name: system_events_source_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX system_events_source_created_at_idx ON public.system_events USING btree (source, created_at DESC);


--
-- Name: tag_acquisition_lines_acquisition_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_acquisition_lines_acquisition_idx ON public.tag_acquisition_lines USING btree (acquisition_id);


--
-- Name: tag_acquisition_units_one_active_per_tag; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tag_acquisition_units_one_active_per_tag ON public.tag_acquisition_units USING btree (tag_id) WHERE (returned_at IS NULL);


--
-- Name: tag_acquisition_units_tag_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_acquisition_units_tag_idx ON public.tag_acquisition_units USING btree (tag_id, assigned_at);


--
-- Name: tag_acquisitions_external_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tag_acquisitions_external_unique ON public.tag_acquisitions USING btree (source, external_ref) WHERE (external_ref IS NOT NULL);


--
-- Name: tag_acquisitions_organization_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_acquisitions_organization_idx ON public.tag_acquisitions USING btree (organization_id, purchased_at);


--
-- Name: tag_acquisitions_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_acquisitions_rep_idx ON public.tag_acquisitions USING btree (rep_id, purchased_at);


--
-- Name: tag_batches_batch_code_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tag_batches_batch_code_unique ON public.tag_batches USING btree (batch_code);


--
-- Name: tag_batches_organization_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_batches_organization_idx ON public.tag_batches USING btree (organization_id, created_at);


--
-- Name: tag_destination_history_tag_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_destination_history_tag_idx ON public.tag_destination_history USING btree (tag_id, created_at DESC);


--
-- Name: tag_direct_writes_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_direct_writes_rep_idx ON public.tag_direct_writes USING btree (rep_id, created_at DESC);


--
-- Name: tag_events_lead_occurred_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_events_lead_occurred_idx ON public.tag_events USING btree (lead_id, occurred_at);


--
-- Name: tag_events_occurred_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_events_occurred_idx ON public.tag_events USING btree (occurred_at);


--
-- Name: tag_events_rep_occurred_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_events_rep_occurred_idx ON public.tag_events USING btree (rep_id, occurred_at);


--
-- Name: tag_events_tag_occurred_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_events_tag_occurred_idx ON public.tag_events USING btree (tag_id, occurred_at);


--
-- Name: tag_journey_entries_batch_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_journey_entries_batch_idx ON public.tag_journey_entries USING btree (batch_id, occurred_at DESC) WHERE (batch_id IS NOT NULL);


--
-- Name: tag_journey_entries_kit_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_journey_entries_kit_idx ON public.tag_journey_entries USING btree (kit_id, occurred_at DESC) WHERE (kit_id IS NOT NULL);


--
-- Name: tag_journey_entries_lead_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_journey_entries_lead_idx ON public.tag_journey_entries USING btree (lead_id, occurred_at DESC) WHERE (lead_id IS NOT NULL);


--
-- Name: tag_journey_entries_occurred_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_journey_entries_occurred_idx ON public.tag_journey_entries USING btree (occurred_at DESC);


--
-- Name: tag_journey_entries_plan_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_journey_entries_plan_idx ON public.tag_journey_entries USING btree (plan_id) WHERE (plan_id IS NOT NULL);


--
-- Name: tag_journey_entries_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_journey_entries_rep_idx ON public.tag_journey_entries USING btree (rep_id, occurred_at DESC) WHERE (rep_id IS NOT NULL);


--
-- Name: tag_journey_entries_tag_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_journey_entries_tag_idx ON public.tag_journey_entries USING btree (tag_id, occurred_at DESC) WHERE (tag_id IS NOT NULL);


--
-- Name: tag_kit_items_tag_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_kit_items_tag_idx ON public.tag_kit_items USING btree (tag_id);


--
-- Name: tag_kits_kit_number_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tag_kits_kit_number_unique ON public.tag_kits USING btree (kit_number);


--
-- Name: tag_kits_organization_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_kits_organization_idx ON public.tag_kits USING btree (organization_id, created_at DESC);


--
-- Name: tag_kits_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_kits_rep_idx ON public.tag_kits USING btree (rep_id, created_at);


--
-- Name: tag_plans_batch_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_plans_batch_idx ON public.tag_plans USING btree (batch_id) WHERE (batch_id IS NOT NULL);


--
-- Name: tag_plans_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_plans_status_idx ON public.tag_plans USING btree (status, created_at DESC);


--
-- Name: tag_plans_tag_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_plans_tag_idx ON public.tag_plans USING btree (tag_id) WHERE (tag_id IS NOT NULL);


--
-- Name: tag_provisioning_devices_pairing_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tag_provisioning_devices_pairing_unique ON public.tag_provisioning_devices USING btree (pairing_code_hash) WHERE (pairing_code_hash IS NOT NULL);


--
-- Name: tag_provisioning_devices_token_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tag_provisioning_devices_token_unique ON public.tag_provisioning_devices USING btree (token_hash) WHERE (token_hash IS NOT NULL);


--
-- Name: tag_provisioning_events_device_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_provisioning_events_device_idx ON public.tag_provisioning_events USING btree (device_id, created_at DESC);


--
-- Name: tag_provisioning_events_job_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_provisioning_events_job_idx ON public.tag_provisioning_events USING btree (job_id, created_at);


--
-- Name: tag_provisioning_jobs_one_open_per_tag; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tag_provisioning_jobs_one_open_per_tag ON public.tag_provisioning_jobs USING btree (tag_id) WHERE (status = ANY (ARRAY['pending'::text, 'claimed'::text, 'writing'::text, 'verifying'::text]));


--
-- Name: tag_provisioning_jobs_open_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_provisioning_jobs_open_idx ON public.tag_provisioning_jobs USING btree (status, created_at) WHERE (status = ANY (ARRAY['pending'::text, 'claimed'::text, 'writing'::text, 'verifying'::text]));


--
-- Name: tag_provisioning_jobs_tag_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_provisioning_jobs_tag_idx ON public.tag_provisioning_jobs USING btree (tag_id, created_at DESC);


--
-- Name: tag_showcase_items_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_showcase_items_order_idx ON public.tag_showcase_items USING btree (is_published, sort_order, created_at);


--
-- Name: tag_stock_movements_idempotency_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tag_stock_movements_idempotency_unique ON public.tag_stock_movements USING btree (actor_user_id, idempotency_key) WHERE ((actor_user_id IS NOT NULL) AND (idempotency_key IS NOT NULL));


--
-- Name: tag_stock_movements_reference_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_stock_movements_reference_idx ON public.tag_stock_movements USING btree (reference_type, reference_id);


--
-- Name: tag_stock_movements_tag_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tag_stock_movements_tag_idx ON public.tag_stock_movements USING btree (tag_id, created_at);


--
-- Name: tags_batch_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tags_batch_idx ON public.tags USING btree (batch_id);


--
-- Name: tags_batch_serial_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tags_batch_serial_unique ON public.tags USING btree (batch_id, serial_number) WHERE ((batch_id IS NOT NULL) AND (serial_number IS NOT NULL));


--
-- Name: tags_customer_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tags_customer_order_idx ON public.tags USING btree (customer_order_line_id) WHERE (customer_order_line_id IS NOT NULL);


--
-- Name: tags_intake_idempotency_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tags_intake_idempotency_unique ON public.tags USING btree (registered_by_user_id, intake_idempotency_key) WHERE ((registered_by_user_id IS NOT NULL) AND (intake_idempotency_key IS NOT NULL));


--
-- Name: tags_lead_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tags_lead_idx ON public.tags USING btree (lead_id);


--
-- Name: tags_organization_house_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tags_organization_house_idx ON public.tags USING btree (organization_id, rep_id, stock_status);


--
-- Name: tags_organization_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tags_organization_idx ON public.tags USING btree (organization_id, status);


--
-- Name: tags_public_code_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tags_public_code_unique ON public.tags USING btree (public_code);


--
-- Name: tags_rep_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tags_rep_idx ON public.tags USING btree (rep_id, status);


--
-- Name: tags_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tags_status_idx ON public.tags USING btree (status);


--
-- Name: tags_stock_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tags_stock_status_idx ON public.tags USING btree (stock_status, custodian_rep_id);


--
-- Name: tenants_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tenants_status_idx ON public.tenants USING btree (status);


--
-- Name: twilio_settings_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX twilio_settings_tenant_id_idx ON public.twilio_settings USING btree (tenant_id);


--
-- Name: user_tenants_tenant_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX user_tenants_tenant_id_idx ON public.user_tenants USING btree (tenant_id);


--
-- Name: user_tenants_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX user_tenants_user_id_idx ON public.user_tenants USING btree (user_id);


--
-- Name: users_phone_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX users_phone_unique ON public.users USING btree (phone) WHERE (phone IS NOT NULL);


--
-- Name: visitor_sessions_converted_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX visitor_sessions_converted_idx ON public.visitor_sessions USING btree (converted);


--
-- Name: visitor_sessions_first_seen_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX visitor_sessions_first_seen_at_idx ON public.visitor_sessions USING btree (first_seen_at);


--
-- Name: visitor_sessions_ft_source_channel_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX visitor_sessions_ft_source_channel_idx ON public.visitor_sessions USING btree (ft_source_channel);


--
-- Name: visitor_sessions_last_seen_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX visitor_sessions_last_seen_at_idx ON public.visitor_sessions USING btree (last_seen_at);


--
-- Name: visitor_sessions_visitor_id_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX visitor_sessions_visitor_id_unique ON public.visitor_sessions USING btree (visitor_id);


--
-- Name: whiteboards_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX whiteboards_created_at_idx ON public.whiteboards USING btree (created_at DESC);


--
-- Name: xphere_integrations_inbound_key_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX xphere_integrations_inbound_key_idx ON public.xphere_integrations USING btree (inbound_api_key);


--
-- Name: xphere_integrations_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX xphere_integrations_user_idx ON public.xphere_integrations USING btree (user_id);


--
-- Name: customer_order_events customer_order_events_immutable; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER customer_order_events_immutable BEFORE DELETE OR UPDATE ON public.customer_order_events FOR EACH ROW EXECUTE FUNCTION public.customer_order_append_only();


--
-- Name: customer_order_payments customer_order_payments_immutable; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER customer_order_payments_immutable BEFORE DELETE OR UPDATE ON public.customer_order_payments FOR EACH ROW EXECUTE FUNCTION public.customer_order_append_only();


--
-- Name: customer_order_pieces customer_order_ready_task; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER customer_order_ready_task AFTER INSERT OR UPDATE OF state ON public.customer_order_pieces FOR EACH ROW EXECUTE FUNCTION public.customer_order_ready_task();


--
-- Name: contract_events protect_contract_event; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER protect_contract_event BEFORE DELETE OR UPDATE ON public.contract_events FOR EACH ROW EXECUTE FUNCTION public.protect_contract_event();


--
-- Name: contracts protect_contract_record; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER protect_contract_record BEFORE DELETE OR UPDATE ON public.contracts FOR EACH ROW EXECUTE FUNCTION public.protect_contract_record();


--
-- Name: tags protect_customer_order_piece; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER protect_customer_order_piece BEFORE UPDATE ON public.tags FOR EACH ROW EXECUTE FUNCTION public.protect_customer_order_piece();


--
-- Name: tag_destination_history tag_destination_history_no_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tag_destination_history_no_update BEFORE UPDATE ON public.tag_destination_history FOR EACH ROW EXECUTE FUNCTION public.tag_destination_history_immutable();


--
-- Name: tag_journey_entries tag_journey_entries_append_only; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tag_journey_entries_append_only BEFORE UPDATE ON public.tag_journey_entries FOR EACH ROW EXECUTE FUNCTION public.tag_journey_entries_append_only();


--
-- Name: tag_stock_movements tag_stock_movements_no_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tag_stock_movements_no_update BEFORE DELETE OR UPDATE ON public.tag_stock_movements FOR EACH ROW EXECUTE FUNCTION public.tag_stock_movements_immutable();


--
-- Name: analytics_event_hits analytics_event_hits_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.analytics_event_hits
    ADD CONSTRAINT analytics_event_hits_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: attribution_conversions attribution_conversions_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attribution_conversions
    ADD CONSTRAINT attribution_conversions_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.form_leads(id) ON DELETE SET NULL;


--
-- Name: attribution_conversions attribution_conversions_visitor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attribution_conversions
    ADD CONSTRAINT attribution_conversions_visitor_id_fkey FOREIGN KEY (visitor_id) REFERENCES public.visitor_sessions(id) ON DELETE SET NULL;


--
-- Name: auth_access_requests auth_access_requests_reviewed_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_access_requests
    ADD CONSTRAINT auth_access_requests_reviewed_by_user_id_fkey FOREIGN KEY (reviewed_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: auth_access_requests auth_access_requests_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_access_requests
    ADD CONSTRAINT auth_access_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: auth_google_identities auth_google_identities_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth_google_identities
    ADD CONSTRAINT auth_google_identities_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: blog_posts blog_posts_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_posts
    ADD CONSTRAINT blog_posts_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: blog_rss_items blog_rss_items_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.blog_rss_items
    ADD CONSTRAINT blog_rss_items_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.blog_rss_sources(id) ON DELETE CASCADE;


--
-- Name: bookings bookings_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: chat_integrations chat_integrations_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_integrations
    ADD CONSTRAINT chat_integrations_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: chat_settings chat_settings_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_settings
    ADD CONSTRAINT chat_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: company_settings company_settings_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.company_settings
    ADD CONSTRAINT company_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: contract_events contract_events_contract_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contract_events
    ADD CONSTRAINT contract_events_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id);


--
-- Name: conversation_messages conversation_messages_conversation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_messages
    ADD CONSTRAINT conversation_messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;


--
-- Name: conversation_messages conversation_messages_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_messages
    ADD CONSTRAINT conversation_messages_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: conversations conversations_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: customer_order_artwork customer_order_artwork_line_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_artwork
    ADD CONSTRAINT customer_order_artwork_line_id_fkey FOREIGN KEY (line_id) REFERENCES public.customer_order_lines(id) ON DELETE RESTRICT;


--
-- Name: customer_order_deliveries customer_order_deliveries_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_deliveries
    ADD CONSTRAINT customer_order_deliveries_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.customer_orders(id) ON DELETE RESTRICT;


--
-- Name: customer_order_deliveries customer_order_deliveries_sale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_deliveries
    ADD CONSTRAINT customer_order_deliveries_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales_sales(id) ON DELETE RESTRICT;


--
-- Name: customer_order_events customer_order_events_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_events
    ADD CONSTRAINT customer_order_events_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.customer_orders(id) ON DELETE RESTRICT;


--
-- Name: customer_order_lines customer_order_lines_model_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_lines
    ADD CONSTRAINT customer_order_lines_model_id_fkey FOREIGN KEY (model_id) REFERENCES public.print_models(id) ON DELETE RESTRICT;


--
-- Name: customer_order_lines customer_order_lines_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_lines
    ADD CONSTRAINT customer_order_lines_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.customer_orders(id) ON DELETE RESTRICT;


--
-- Name: customer_order_lines customer_order_lines_producer_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_lines
    ADD CONSTRAINT customer_order_lines_producer_organization_id_fkey FOREIGN KEY (producer_organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: customer_order_lines customer_order_lines_sales_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_lines
    ADD CONSTRAINT customer_order_lines_sales_product_id_fkey FOREIGN KEY (sales_product_id) REFERENCES public.sales_products(id) ON DELETE RESTRICT;


--
-- Name: customer_order_lines customer_order_lines_version_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_lines
    ADD CONSTRAINT customer_order_lines_version_id_fkey FOREIGN KEY (version_id) REFERENCES public.print_model_versions(id) ON DELETE RESTRICT;


--
-- Name: customer_order_payments customer_order_payments_delivery_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_payments
    ADD CONSTRAINT customer_order_payments_delivery_id_fkey FOREIGN KEY (delivery_id) REFERENCES public.customer_order_deliveries(id) ON DELETE RESTRICT;


--
-- Name: customer_order_payments customer_order_payments_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_payments
    ADD CONSTRAINT customer_order_payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.customer_orders(id) ON DELETE RESTRICT;


--
-- Name: customer_order_payments customer_order_payments_reference_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_payments
    ADD CONSTRAINT customer_order_payments_reference_id_fkey FOREIGN KEY (reference_id) REFERENCES public.customer_order_payments(id) ON DELETE RESTRICT;


--
-- Name: customer_order_pieces customer_order_pieces_delivery_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_pieces
    ADD CONSTRAINT customer_order_pieces_delivery_id_fkey FOREIGN KEY (delivery_id) REFERENCES public.customer_order_deliveries(id) ON DELETE RESTRICT;


--
-- Name: customer_order_pieces customer_order_pieces_line_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_pieces
    ADD CONSTRAINT customer_order_pieces_line_id_fkey FOREIGN KEY (line_id) REFERENCES public.customer_order_lines(id) ON DELETE RESTRICT;


--
-- Name: customer_order_pieces customer_order_pieces_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_pieces
    ADD CONSTRAINT customer_order_pieces_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE RESTRICT;


--
-- Name: customer_orders customer_orders_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id) ON DELETE RESTRICT;


--
-- Name: customer_orders customer_orders_opportunity_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_opportunity_id_fkey FOREIGN KEY (opportunity_id) REFERENCES public.sales_opportunities_local(id) ON DELETE RESTRICT;


--
-- Name: customer_orders customer_orders_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: customer_orders customer_orders_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id) ON DELETE RESTRICT;


--
-- Name: customer_orders customer_orders_visit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.sales_visits(id) ON DELETE SET NULL;


--
-- Name: domains domains_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.domains
    ADD CONSTRAINT domains_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: estimate_views estimate_views_estimate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estimate_views
    ADD CONSTRAINT estimate_views_estimate_id_fkey FOREIGN KEY (estimate_id) REFERENCES public.estimates(id) ON DELETE CASCADE;


--
-- Name: faqs faqs_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faqs
    ADD CONSTRAINT faqs_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: form_leads form_leads_form_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_leads
    ADD CONSTRAINT form_leads_form_id_fkey FOREIGN KEY (form_id) REFERENCES public.forms(id) ON DELETE SET NULL;


--
-- Name: form_leads form_leads_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_leads
    ADD CONSTRAINT form_leads_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: form_leads form_leads_visitor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.form_leads
    ADD CONSTRAINT form_leads_visitor_id_fkey FOREIGN KEY (visitor_id) REFERENCES public.visitor_sessions(id) ON DELETE SET NULL;


--
-- Name: hub_access_events hub_access_events_live_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_access_events
    ADD CONSTRAINT hub_access_events_live_id_fkey FOREIGN KEY (live_id) REFERENCES public.hub_lives(id) ON DELETE CASCADE;


--
-- Name: hub_access_events hub_access_events_participant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_access_events
    ADD CONSTRAINT hub_access_events_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES public.hub_participants(id) ON DELETE SET NULL;


--
-- Name: hub_access_events hub_access_events_registration_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_access_events
    ADD CONSTRAINT hub_access_events_registration_id_fkey FOREIGN KEY (registration_id) REFERENCES public.hub_registrations(id) ON DELETE SET NULL;


--
-- Name: hub_registrations hub_registrations_live_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_registrations
    ADD CONSTRAINT hub_registrations_live_id_fkey FOREIGN KEY (live_id) REFERENCES public.hub_lives(id) ON DELETE CASCADE;


--
-- Name: hub_registrations hub_registrations_participant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hub_registrations
    ADD CONSTRAINT hub_registrations_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES public.hub_participants(id) ON DELETE CASCADE;


--
-- Name: integration_settings integration_settings_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.integration_settings
    ADD CONSTRAINT integration_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: lead_customer_contacts lead_customer_contacts_created_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_customer_contacts
    ADD CONSTRAINT lead_customer_contacts_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: lead_customer_contacts lead_customer_contacts_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lead_customer_contacts
    ADD CONSTRAINT lead_customer_contacts_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id) ON DELETE CASCADE;


--
-- Name: mcp_audit_logs mcp_audit_logs_token_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mcp_audit_logs
    ADD CONSTRAINT mcp_audit_logs_token_id_fkey FOREIGN KEY (token_id) REFERENCES public.api_tokens(id) ON DELETE SET NULL;


--
-- Name: mcp_oauth_codes mcp_oauth_codes_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mcp_oauth_codes
    ADD CONSTRAINT mcp_oauth_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: mcp_oauth_tokens mcp_oauth_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mcp_oauth_tokens
    ADD CONSTRAINT mcp_oauth_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: oauth_codes oauth_codes_token_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.oauth_codes
    ADD CONSTRAINT oauth_codes_token_id_fkey FOREIGN KEY (token_id) REFERENCES public.api_tokens(id) ON DELETE CASCADE;


--
-- Name: organization_audit_log organization_audit_log_actor_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_audit_log
    ADD CONSTRAINT organization_audit_log_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: organization_audit_log organization_audit_log_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_audit_log
    ADD CONSTRAINT organization_audit_log_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_audit_log organization_audit_log_target_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_audit_log
    ADD CONSTRAINT organization_audit_log_target_rep_id_fkey FOREIGN KEY (target_rep_id) REFERENCES public.sales_reps(id) ON DELETE SET NULL;


--
-- Name: organization_links organization_links_created_by_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_links
    ADD CONSTRAINT organization_links_created_by_fk FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: organization_links organization_links_producer_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_links
    ADD CONSTRAINT organization_links_producer_fk FOREIGN KEY (producer_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_links organization_links_seller_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_links
    ADD CONSTRAINT organization_links_seller_fk FOREIGN KEY (seller_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_memberships organization_memberships_created_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_memberships
    ADD CONSTRAINT organization_memberships_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: organization_memberships organization_memberships_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_memberships
    ADD CONSTRAINT organization_memberships_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: organization_memberships organization_memberships_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organization_memberships
    ADD CONSTRAINT organization_memberships_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id) ON DELETE CASCADE;


--
-- Name: organizations organizations_created_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: presentation_views presentation_views_presentation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.presentation_views
    ADD CONSTRAINT presentation_views_presentation_id_fkey FOREIGN KEY (presentation_id) REFERENCES public.presentations(id) ON DELETE CASCADE;


--
-- Name: print_job_files print_job_files_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_job_files
    ADD CONSTRAINT print_job_files_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.print_jobs(id) ON DELETE CASCADE;


--
-- Name: print_jobs print_jobs_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_jobs
    ADD CONSTRAINT print_jobs_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.tag_batches(id) ON DELETE SET NULL;


--
-- Name: print_jobs print_jobs_device_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_jobs
    ADD CONSTRAINT print_jobs_device_id_fkey FOREIGN KEY (device_id) REFERENCES public.tag_provisioning_devices(id) ON DELETE SET NULL;


--
-- Name: print_jobs print_jobs_model_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_jobs
    ADD CONSTRAINT print_jobs_model_id_fkey FOREIGN KEY (model_id) REFERENCES public.print_models(id) ON DELETE RESTRICT;


--
-- Name: print_jobs print_jobs_organization_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_jobs
    ADD CONSTRAINT print_jobs_organization_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: print_jobs print_jobs_request_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_jobs
    ADD CONSTRAINT print_jobs_request_fk FOREIGN KEY (request_id) REFERENCES public.print_requests(id) ON DELETE SET NULL;


--
-- Name: print_jobs print_jobs_send_device_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_jobs
    ADD CONSTRAINT print_jobs_send_device_fk FOREIGN KEY (send_device_id) REFERENCES public.tag_provisioning_devices(id) ON DELETE SET NULL;


--
-- Name: print_jobs print_jobs_version_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_jobs
    ADD CONSTRAINT print_jobs_version_id_fkey FOREIGN KEY (version_id) REFERENCES public.print_model_versions(id) ON DELETE RESTRICT;


--
-- Name: print_model_versions print_model_versions_fixes_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_model_versions
    ADD CONSTRAINT print_model_versions_fixes_batch_id_fkey FOREIGN KEY (fixes_batch_id) REFERENCES public.tag_batches(id) ON DELETE SET NULL;


--
-- Name: print_model_versions print_model_versions_model_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_model_versions
    ADD CONSTRAINT print_model_versions_model_id_fkey FOREIGN KEY (model_id) REFERENCES public.print_models(id) ON DELETE CASCADE;


--
-- Name: print_models print_models_current_version_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_models
    ADD CONSTRAINT print_models_current_version_fk FOREIGN KEY (current_version_id) REFERENCES public.print_model_versions(id) ON DELETE SET NULL;


--
-- Name: print_models print_models_customer_order_line_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_models
    ADD CONSTRAINT print_models_customer_order_line_id_fkey FOREIGN KEY (customer_order_line_id) REFERENCES public.customer_order_lines(id) ON DELETE RESTRICT;


--
-- Name: print_models print_models_sales_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_models
    ADD CONSTRAINT print_models_sales_product_id_fkey FOREIGN KEY (sales_product_id) REFERENCES public.sales_products(id) ON DELETE SET NULL;


--
-- Name: print_part_movements print_part_movements_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_part_movements
    ADD CONSTRAINT print_part_movements_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.tag_batches(id) ON DELETE SET NULL;


--
-- Name: print_part_movements print_part_movements_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_part_movements
    ADD CONSTRAINT print_part_movements_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.print_jobs(id) ON DELETE SET NULL;


--
-- Name: print_part_movements print_part_movements_model_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_part_movements
    ADD CONSTRAINT print_part_movements_model_id_fkey FOREIGN KEY (model_id) REFERENCES public.print_models(id) ON DELETE CASCADE;


--
-- Name: print_requests print_requests_customer_order_line_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_requests
    ADD CONSTRAINT print_requests_customer_order_line_id_fkey FOREIGN KEY (customer_order_line_id) REFERENCES public.customer_order_lines(id) ON DELETE RESTRICT;


--
-- Name: print_requests print_requests_model_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_requests
    ADD CONSTRAINT print_requests_model_id_fkey FOREIGN KEY (model_id) REFERENCES public.print_models(id) ON DELETE RESTRICT;


--
-- Name: print_requests print_requests_organization_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_requests
    ADD CONSTRAINT print_requests_organization_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: print_requests print_requests_replaces_job_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_requests
    ADD CONSTRAINT print_requests_replaces_job_fk FOREIGN KEY (replaces_job_id) REFERENCES public.print_jobs(id) ON DELETE SET NULL;


--
-- Name: print_requests print_requests_version_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_requests
    ADD CONSTRAINT print_requests_version_id_fkey FOREIGN KEY (version_id) REFERENCES public.print_model_versions(id) ON DELETE RESTRICT;


--
-- Name: prospecting_candidates prospecting_candidates_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_candidates
    ADD CONSTRAINT prospecting_candidates_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.prospecting_jobs(id) ON DELETE CASCADE;


--
-- Name: prospecting_candidates prospecting_candidates_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_candidates
    ADD CONSTRAINT prospecting_candidates_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id) ON DELETE SET NULL;


--
-- Name: prospecting_candidates prospecting_candidates_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_candidates
    ADD CONSTRAINT prospecting_candidates_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id) ON DELETE CASCADE;


--
-- Name: prospecting_candidates prospecting_candidates_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_candidates
    ADD CONSTRAINT prospecting_candidates_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.prospecting_runs(id) ON DELETE CASCADE;


--
-- Name: prospecting_jobs prospecting_jobs_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_jobs
    ADD CONSTRAINT prospecting_jobs_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id) ON DELETE CASCADE;


--
-- Name: prospecting_route_stops prospecting_route_stops_candidate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_route_stops
    ADD CONSTRAINT prospecting_route_stops_candidate_id_fkey FOREIGN KEY (candidate_id) REFERENCES public.prospecting_candidates(id) ON DELETE SET NULL;


--
-- Name: prospecting_route_stops prospecting_route_stops_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_route_stops
    ADD CONSTRAINT prospecting_route_stops_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id) ON DELETE SET NULL;


--
-- Name: prospecting_route_stops prospecting_route_stops_route_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_route_stops
    ADD CONSTRAINT prospecting_route_stops_route_id_fkey FOREIGN KEY (route_id) REFERENCES public.prospecting_routes(id) ON DELETE CASCADE;


--
-- Name: prospecting_route_stops prospecting_route_stops_visit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_route_stops
    ADD CONSTRAINT prospecting_route_stops_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.sales_visits(id) ON DELETE SET NULL;


--
-- Name: prospecting_routes prospecting_routes_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_routes
    ADD CONSTRAINT prospecting_routes_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.prospecting_jobs(id) ON DELETE SET NULL;


--
-- Name: prospecting_routes prospecting_routes_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_routes
    ADD CONSTRAINT prospecting_routes_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id) ON DELETE CASCADE;


--
-- Name: prospecting_runs prospecting_runs_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_runs
    ADD CONSTRAINT prospecting_runs_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.prospecting_jobs(id) ON DELETE CASCADE;


--
-- Name: prospecting_runs prospecting_runs_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospecting_runs
    ADD CONSTRAINT prospecting_runs_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id) ON DELETE CASCADE;


--
-- Name: sales_lead_contacts sales_account_contacts_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_lead_contacts
    ADD CONSTRAINT sales_account_contacts_account_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id);


--
-- Name: sales_lead_locations sales_account_locations_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_lead_locations
    ADD CONSTRAINT sales_account_locations_account_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id);


--
-- Name: sales_leads sales_accounts_owner_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_leads
    ADD CONSTRAINT sales_accounts_owner_rep_id_fkey FOREIGN KEY (owner_rep_id) REFERENCES public.sales_reps(id);


--
-- Name: sales_consignment_movements sales_consignment_movements_consignment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignment_movements
    ADD CONSTRAINT sales_consignment_movements_consignment_id_fkey FOREIGN KEY (consignment_id) REFERENCES public.sales_consignments(id) ON DELETE CASCADE;


--
-- Name: sales_consignment_movements sales_consignment_movements_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignment_movements
    ADD CONSTRAINT sales_consignment_movements_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id);


--
-- Name: sales_consignment_movements sales_consignment_movements_sale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignment_movements
    ADD CONSTRAINT sales_consignment_movements_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales_sales(id) ON DELETE SET NULL;


--
-- Name: sales_consignment_movements sales_consignment_movements_visit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignment_movements
    ADD CONSTRAINT sales_consignment_movements_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.sales_visits(id) ON DELETE SET NULL;


--
-- Name: sales_consignments sales_consignments_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignments
    ADD CONSTRAINT sales_consignments_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id);


--
-- Name: sales_consignments sales_consignments_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignments
    ADD CONSTRAINT sales_consignments_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: sales_consignments sales_consignments_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignments
    ADD CONSTRAINT sales_consignments_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.sales_products(id);


--
-- Name: sales_consignments sales_consignments_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_consignments
    ADD CONSTRAINT sales_consignments_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id);


--
-- Name: sales_leads sales_leads_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_leads
    ADD CONSTRAINT sales_leads_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: sales_opportunities_local sales_opportunities_local_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_opportunities_local
    ADD CONSTRAINT sales_opportunities_local_account_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id);


--
-- Name: sales_opportunities_local sales_opportunities_local_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_opportunities_local
    ADD CONSTRAINT sales_opportunities_local_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id);


--
-- Name: sales_opportunities_local sales_opportunities_local_visit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_opportunities_local
    ADD CONSTRAINT sales_opportunities_local_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.sales_visits(id);


--
-- Name: sales_product_price_tiers sales_product_price_tiers_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_product_price_tiers
    ADD CONSTRAINT sales_product_price_tiers_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.sales_products(id) ON DELETE CASCADE;


--
-- Name: sales_push_subscriptions sales_push_subscriptions_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_push_subscriptions
    ADD CONSTRAINT sales_push_subscriptions_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id) ON DELETE CASCADE;


--
-- Name: sales_reps sales_reps_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_reps
    ADD CONSTRAINT sales_reps_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: sales_reps sales_reps_vcard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_reps
    ADD CONSTRAINT sales_reps_vcard_id_fkey FOREIGN KEY (vcard_id) REFERENCES public.vcards(id);


--
-- Name: sales_sale_items sales_sale_items_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sale_items
    ADD CONSTRAINT sales_sale_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.sales_products(id);


--
-- Name: sales_sale_items sales_sale_items_sale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sale_items
    ADD CONSTRAINT sales_sale_items_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales_sales(id) ON DELETE CASCADE;


--
-- Name: sales_sale_tags sales_sale_tags_acquisition_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sale_tags
    ADD CONSTRAINT sales_sale_tags_acquisition_unit_id_fkey FOREIGN KEY (acquisition_unit_id) REFERENCES public.tag_acquisition_units(id) ON DELETE SET NULL;


--
-- Name: sales_sale_tags sales_sale_tags_sale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sale_tags
    ADD CONSTRAINT sales_sale_tags_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales_sales(id) ON DELETE CASCADE;


--
-- Name: sales_sale_tags sales_sale_tags_sale_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sale_tags
    ADD CONSTRAINT sales_sale_tags_sale_item_id_fkey FOREIGN KEY (sale_item_id) REFERENCES public.sales_sale_items(id) ON DELETE CASCADE;


--
-- Name: sales_sale_tags sales_sale_tags_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sale_tags
    ADD CONSTRAINT sales_sale_tags_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE RESTRICT;


--
-- Name: sales_sales sales_sales_consignment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sales
    ADD CONSTRAINT sales_sales_consignment_id_fkey FOREIGN KEY (consignment_id) REFERENCES public.sales_consignments(id);


--
-- Name: sales_sales sales_sales_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sales
    ADD CONSTRAINT sales_sales_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id);


--
-- Name: sales_sales sales_sales_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sales
    ADD CONSTRAINT sales_sales_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: sales_sales sales_sales_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sales
    ADD CONSTRAINT sales_sales_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id);


--
-- Name: sales_sales sales_sales_visit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_sales
    ADD CONSTRAINT sales_sales_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.sales_visits(id) ON DELETE SET NULL;


--
-- Name: sales_tasks sales_tasks_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_tasks
    ADD CONSTRAINT sales_tasks_account_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id);


--
-- Name: sales_tasks sales_tasks_created_by_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_tasks
    ADD CONSTRAINT sales_tasks_created_by_rep_id_fkey FOREIGN KEY (created_by_rep_id) REFERENCES public.sales_reps(id) ON DELETE SET NULL;


--
-- Name: sales_tasks sales_tasks_customer_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_tasks
    ADD CONSTRAINT sales_tasks_customer_order_id_fkey FOREIGN KEY (customer_order_id) REFERENCES public.customer_orders(id) ON DELETE RESTRICT;


--
-- Name: sales_tasks sales_tasks_opportunity_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_tasks
    ADD CONSTRAINT sales_tasks_opportunity_id_fkey FOREIGN KEY (opportunity_id) REFERENCES public.sales_opportunities_local(id);


--
-- Name: sales_tasks sales_tasks_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_tasks
    ADD CONSTRAINT sales_tasks_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: sales_tasks sales_tasks_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_tasks
    ADD CONSTRAINT sales_tasks_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id);


--
-- Name: sales_tasks sales_tasks_visit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_tasks
    ADD CONSTRAINT sales_tasks_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.sales_visits(id);


--
-- Name: sales_visit_actions sales_visit_actions_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visit_actions
    ADD CONSTRAINT sales_visit_actions_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id);


--
-- Name: sales_visit_actions sales_visit_actions_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visit_actions
    ADD CONSTRAINT sales_visit_actions_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id);


--
-- Name: sales_visit_actions sales_visit_actions_visit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visit_actions
    ADD CONSTRAINT sales_visit_actions_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.sales_visits(id) ON DELETE CASCADE;


--
-- Name: sales_visit_notes sales_visit_notes_created_by_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visit_notes
    ADD CONSTRAINT sales_visit_notes_created_by_rep_id_fkey FOREIGN KEY (created_by_rep_id) REFERENCES public.sales_reps(id);


--
-- Name: sales_visit_notes sales_visit_notes_visit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visit_notes
    ADD CONSTRAINT sales_visit_notes_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.sales_visits(id);


--
-- Name: sales_visits sales_visits_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visits
    ADD CONSTRAINT sales_visits_account_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id);


--
-- Name: sales_visits sales_visits_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visits
    ADD CONSTRAINT sales_visits_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.sales_lead_locations(id);


--
-- Name: sales_visits sales_visits_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales_visits
    ADD CONSTRAINT sales_visits_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id);


--
-- Name: service_areas service_areas_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_areas
    ADD CONSTRAINT service_areas_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: tag_acquisition_lines tag_acquisition_lines_acquisition_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_acquisition_lines
    ADD CONSTRAINT tag_acquisition_lines_acquisition_id_fkey FOREIGN KEY (acquisition_id) REFERENCES public.tag_acquisitions(id) ON DELETE CASCADE;


--
-- Name: tag_acquisition_lines tag_acquisition_lines_sales_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_acquisition_lines
    ADD CONSTRAINT tag_acquisition_lines_sales_product_id_fkey FOREIGN KEY (sales_product_id) REFERENCES public.sales_products(id) ON DELETE SET NULL;


--
-- Name: tag_acquisition_units tag_acquisition_units_acquisition_line_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_acquisition_units
    ADD CONSTRAINT tag_acquisition_units_acquisition_line_id_fkey FOREIGN KEY (acquisition_line_id) REFERENCES public.tag_acquisition_lines(id) ON DELETE CASCADE;


--
-- Name: tag_acquisition_units tag_acquisition_units_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_acquisition_units
    ADD CONSTRAINT tag_acquisition_units_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE RESTRICT;


--
-- Name: tag_acquisitions tag_acquisitions_fulfilled_from_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_acquisitions
    ADD CONSTRAINT tag_acquisitions_fulfilled_from_fk FOREIGN KEY (fulfilled_from_organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: tag_acquisitions tag_acquisitions_kit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_acquisitions
    ADD CONSTRAINT tag_acquisitions_kit_id_fkey FOREIGN KEY (kit_id) REFERENCES public.tag_kits(id) ON DELETE SET NULL;


--
-- Name: tag_acquisitions tag_acquisitions_organization_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_acquisitions
    ADD CONSTRAINT tag_acquisitions_organization_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: tag_acquisitions tag_acquisitions_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_acquisitions
    ADD CONSTRAINT tag_acquisitions_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id);


--
-- Name: tag_batches tag_batches_organization_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_batches
    ADD CONSTRAINT tag_batches_organization_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: tag_batches tag_batches_print_job_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_batches
    ADD CONSTRAINT tag_batches_print_job_fk FOREIGN KEY (print_job_id) REFERENCES public.print_jobs(id) ON DELETE SET NULL;


--
-- Name: tag_batches tag_batches_sales_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_batches
    ADD CONSTRAINT tag_batches_sales_product_id_fkey FOREIGN KEY (sales_product_id) REFERENCES public.sales_products(id) ON DELETE SET NULL;


--
-- Name: tag_destination_history tag_destination_history_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_destination_history
    ADD CONSTRAINT tag_destination_history_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE CASCADE;


--
-- Name: tag_direct_writes tag_direct_writes_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_direct_writes
    ADD CONSTRAINT tag_direct_writes_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id) ON DELETE SET NULL;


--
-- Name: tag_direct_writes tag_direct_writes_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_direct_writes
    ADD CONSTRAINT tag_direct_writes_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id) ON DELETE SET NULL;


--
-- Name: tag_events tag_events_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_events
    ADD CONSTRAINT tag_events_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id) ON DELETE SET NULL;


--
-- Name: tag_events tag_events_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_events
    ADD CONSTRAINT tag_events_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id) ON DELETE SET NULL;


--
-- Name: tag_events tag_events_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_events
    ADD CONSTRAINT tag_events_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE CASCADE;


--
-- Name: tag_journey_entries tag_journey_entries_actor_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_journey_entries
    ADD CONSTRAINT tag_journey_entries_actor_rep_id_fkey FOREIGN KEY (actor_rep_id) REFERENCES public.sales_reps(id) ON DELETE SET NULL;


--
-- Name: tag_journey_entries tag_journey_entries_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_journey_entries
    ADD CONSTRAINT tag_journey_entries_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.tag_batches(id) ON DELETE SET NULL;


--
-- Name: tag_journey_entries tag_journey_entries_kit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_journey_entries
    ADD CONSTRAINT tag_journey_entries_kit_id_fkey FOREIGN KEY (kit_id) REFERENCES public.tag_kits(id) ON DELETE SET NULL;


--
-- Name: tag_journey_entries tag_journey_entries_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_journey_entries
    ADD CONSTRAINT tag_journey_entries_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id) ON DELETE SET NULL;


--
-- Name: tag_journey_entries tag_journey_entries_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_journey_entries
    ADD CONSTRAINT tag_journey_entries_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.tag_plans(id) ON DELETE SET NULL;


--
-- Name: tag_journey_entries tag_journey_entries_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_journey_entries
    ADD CONSTRAINT tag_journey_entries_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id) ON DELETE SET NULL;


--
-- Name: tag_journey_entries tag_journey_entries_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_journey_entries
    ADD CONSTRAINT tag_journey_entries_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE SET NULL;


--
-- Name: tag_kit_items tag_kit_items_kit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_kit_items
    ADD CONSTRAINT tag_kit_items_kit_id_fkey FOREIGN KEY (kit_id) REFERENCES public.tag_kits(id) ON DELETE CASCADE;


--
-- Name: tag_kit_items tag_kit_items_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_kit_items
    ADD CONSTRAINT tag_kit_items_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE SET NULL;


--
-- Name: tag_kits tag_kits_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_kits
    ADD CONSTRAINT tag_kits_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: tag_kits tag_kits_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_kits
    ADD CONSTRAINT tag_kits_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id);


--
-- Name: tag_kits tag_kits_source_organization_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_kits
    ADD CONSTRAINT tag_kits_source_organization_fk FOREIGN KEY (source_organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: tag_plans tag_plans_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_plans
    ADD CONSTRAINT tag_plans_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.tag_batches(id) ON DELETE SET NULL;


--
-- Name: tag_plans tag_plans_kit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_plans
    ADD CONSTRAINT tag_plans_kit_id_fkey FOREIGN KEY (kit_id) REFERENCES public.tag_kits(id) ON DELETE SET NULL;


--
-- Name: tag_plans tag_plans_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_plans
    ADD CONSTRAINT tag_plans_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id) ON DELETE SET NULL;


--
-- Name: tag_plans tag_plans_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_plans
    ADD CONSTRAINT tag_plans_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE SET NULL;


--
-- Name: tag_provisioning_devices tag_provisioning_devices_organization_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_provisioning_devices
    ADD CONSTRAINT tag_provisioning_devices_organization_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: tag_provisioning_events tag_provisioning_events_device_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_provisioning_events
    ADD CONSTRAINT tag_provisioning_events_device_id_fkey FOREIGN KEY (device_id) REFERENCES public.tag_provisioning_devices(id) ON DELETE SET NULL;


--
-- Name: tag_provisioning_events tag_provisioning_events_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_provisioning_events
    ADD CONSTRAINT tag_provisioning_events_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.tag_provisioning_jobs(id) ON DELETE CASCADE;


--
-- Name: tag_provisioning_events tag_provisioning_events_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_provisioning_events
    ADD CONSTRAINT tag_provisioning_events_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE CASCADE;


--
-- Name: tag_provisioning_jobs tag_provisioning_jobs_claimed_by_device_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_provisioning_jobs
    ADD CONSTRAINT tag_provisioning_jobs_claimed_by_device_id_fkey FOREIGN KEY (claimed_by_device_id) REFERENCES public.tag_provisioning_devices(id) ON DELETE SET NULL;


--
-- Name: tag_provisioning_jobs tag_provisioning_jobs_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_provisioning_jobs
    ADD CONSTRAINT tag_provisioning_jobs_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE CASCADE;


--
-- Name: tag_provisioning_jobs tag_provisioning_jobs_target_device_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_provisioning_jobs
    ADD CONSTRAINT tag_provisioning_jobs_target_device_id_fkey FOREIGN KEY (target_device_id) REFERENCES public.tag_provisioning_devices(id) ON DELETE SET NULL;


--
-- Name: tag_stock_movements tag_stock_movements_from_custodian_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_stock_movements
    ADD CONSTRAINT tag_stock_movements_from_custodian_rep_id_fkey FOREIGN KEY (from_custodian_rep_id) REFERENCES public.sales_reps(id) ON DELETE SET NULL;


--
-- Name: tag_stock_movements tag_stock_movements_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_stock_movements
    ADD CONSTRAINT tag_stock_movements_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE CASCADE;


--
-- Name: tag_stock_movements tag_stock_movements_to_custodian_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tag_stock_movements
    ADD CONSTRAINT tag_stock_movements_to_custodian_rep_id_fkey FOREIGN KEY (to_custodian_rep_id) REFERENCES public.sales_reps(id) ON DELETE SET NULL;


--
-- Name: tags tags_activated_by_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_activated_by_rep_id_fkey FOREIGN KEY (activated_by_rep_id) REFERENCES public.sales_reps(id) ON DELETE SET NULL;


--
-- Name: tags tags_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES public.tag_batches(id) ON DELETE SET NULL;


--
-- Name: tags tags_custodian_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_custodian_rep_id_fkey FOREIGN KEY (custodian_rep_id) REFERENCES public.sales_reps(id) ON DELETE SET NULL;


--
-- Name: tags tags_customer_order_line_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_customer_order_line_id_fkey FOREIGN KEY (customer_order_line_id) REFERENCES public.customer_order_lines(id) ON DELETE RESTRICT;


--
-- Name: tags tags_kit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_kit_id_fkey FOREIGN KEY (kit_id) REFERENCES public.tag_kits(id) ON DELETE SET NULL;


--
-- Name: tags tags_lead_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES public.sales_leads(id) ON DELETE SET NULL;


--
-- Name: tags tags_nfc_provisioning_device_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_nfc_provisioning_device_id_fkey FOREIGN KEY (nfc_provisioning_device_id) REFERENCES public.tag_provisioning_devices(id) ON DELETE SET NULL;


--
-- Name: tags tags_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE RESTRICT;


--
-- Name: tags tags_rep_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_rep_id_fkey FOREIGN KEY (rep_id) REFERENCES public.sales_reps(id) ON DELETE SET NULL;


--
-- Name: tags tags_sales_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_sales_product_id_fkey FOREIGN KEY (sales_product_id) REFERENCES public.sales_products(id) ON DELETE SET NULL;


--
-- Name: twilio_settings twilio_settings_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.twilio_settings
    ADD CONSTRAINT twilio_settings_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);


--
-- Name: user_tenants user_tenants_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_tenants
    ADD CONSTRAINT user_tenants_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;


--
-- Name: user_tenants user_tenants_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_tenants
    ADD CONSTRAINT user_tenants_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: xphere_integrations xphere_integrations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.xphere_integrations
    ADD CONSTRAINT xphere_integrations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: _xpot_migrations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public._xpot_migrations ENABLE ROW LEVEL SECURITY;

--
-- Name: ai_generation_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ai_generation_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: analytics_event_hits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.analytics_event_hits ENABLE ROW LEVEL SECURITY;

--
-- Name: api_tokens; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.api_tokens ENABLE ROW LEVEL SECURITY;

--
-- Name: app_branding; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.app_branding ENABLE ROW LEVEL SECURITY;

--
-- Name: attribution_conversions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.attribution_conversions ENABLE ROW LEVEL SECURITY;

--
-- Name: auth_access_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.auth_access_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: auth_google_identities; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.auth_google_identities ENABLE ROW LEVEL SECURITY;

--
-- Name: auth_phone_codes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.auth_phone_codes ENABLE ROW LEVEL SECURITY;

--
-- Name: attribution_conversions authenticated can select conversions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "authenticated can select conversions" ON public.attribution_conversions FOR SELECT TO authenticated USING (true);


--
-- Name: visitor_sessions authenticated can select sessions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "authenticated can select sessions" ON public.visitor_sessions FOR SELECT TO authenticated USING (true);


--
-- Name: blog_generation_jobs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.blog_generation_jobs ENABLE ROW LEVEL SECURITY;

--
-- Name: blog_post_feedback; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.blog_post_feedback ENABLE ROW LEVEL SECURITY;

--
-- Name: blog_posts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;

--
-- Name: blog_rss_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.blog_rss_items ENABLE ROW LEVEL SECURITY;

--
-- Name: blog_rss_sources; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.blog_rss_sources ENABLE ROW LEVEL SECURITY;

--
-- Name: blog_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.blog_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: boards; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.boards ENABLE ROW LEVEL SECURITY;

--
-- Name: bookings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

--
-- Name: bootstrap_tasks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.bootstrap_tasks ENABLE ROW LEVEL SECURITY;

--
-- Name: brand_guidelines; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.brand_guidelines ENABLE ROW LEVEL SECURITY;

--
-- Name: chat_integrations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.chat_integrations ENABLE ROW LEVEL SECURITY;

--
-- Name: chat_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.chat_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: company_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: content_revisions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.content_revisions ENABLE ROW LEVEL SECURITY;

--
-- Name: contract_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.contract_events ENABLE ROW LEVEL SECURITY;

--
-- Name: contracts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;

--
-- Name: conversation_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;

--
-- Name: conversations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_order_artwork; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_order_artwork ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_order_deliveries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_order_deliveries ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_order_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_order_events ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_order_lines; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_order_lines ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_order_payments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_order_payments ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_order_pieces; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_order_pieces ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: deck_documents; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.deck_documents ENABLE ROW LEVEL SECURITY;

--
-- Name: deck_revisions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.deck_revisions ENABLE ROW LEVEL SECURITY;

--
-- Name: domains; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.domains ENABLE ROW LEVEL SECURITY;

--
-- Name: downloadable_apps; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.downloadable_apps ENABLE ROW LEVEL SECURITY;

--
-- Name: estimate_guidelines; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.estimate_guidelines ENABLE ROW LEVEL SECURITY;

--
-- Name: estimate_views; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.estimate_views ENABLE ROW LEVEL SECURITY;

--
-- Name: estimates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.estimates ENABLE ROW LEVEL SECURITY;

--
-- Name: faqs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;

--
-- Name: form_leads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.form_leads ENABLE ROW LEVEL SECURITY;

--
-- Name: forms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.forms ENABLE ROW LEVEL SECURITY;

--
-- Name: hub_access_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.hub_access_events ENABLE ROW LEVEL SECURITY;

--
-- Name: hub_lives; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.hub_lives ENABLE ROW LEVEL SECURITY;

--
-- Name: hub_participants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.hub_participants ENABLE ROW LEVEL SECURITY;

--
-- Name: hub_registrations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.hub_registrations ENABLE ROW LEVEL SECURITY;

--
-- Name: integration_checks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.integration_checks ENABLE ROW LEVEL SECURITY;

--
-- Name: integration_deliveries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.integration_deliveries ENABLE ROW LEVEL SECURITY;

--
-- Name: integration_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.integration_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: landing_page_contents; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.landing_page_contents ENABLE ROW LEVEL SECURITY;

--
-- Name: lead_customer_contacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.lead_customer_contacts ENABLE ROW LEVEL SECURITY;

--
-- Name: live_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.live_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: mcp_audit_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.mcp_audit_logs ENABLE ROW LEVEL SECURITY;

--
-- Name: mcp_oauth_clients; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.mcp_oauth_clients ENABLE ROW LEVEL SECURITY;

--
-- Name: mcp_oauth_codes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.mcp_oauth_codes ENABLE ROW LEVEL SECURITY;

--
-- Name: mcp_oauth_tokens; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.mcp_oauth_tokens ENABLE ROW LEVEL SECURITY;

--
-- Name: mcp_tokens; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.mcp_tokens ENABLE ROW LEVEL SECURITY;

--
-- Name: notification_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;

--
-- Name: oauth_codes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.oauth_codes ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_audit_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_audit_log ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_links ENABLE ROW LEVEL SECURITY;

--
-- Name: organization_memberships; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organization_memberships ENABLE ROW LEVEL SECURITY;

--
-- Name: organizations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

--
-- Name: pages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.pages ENABLE ROW LEVEL SECURITY;

--
-- Name: portfolio_services; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.portfolio_services ENABLE ROW LEVEL SECURITY;

--
-- Name: presentation_views; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.presentation_views ENABLE ROW LEVEL SECURITY;

--
-- Name: presentations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.presentations ENABLE ROW LEVEL SECURITY;

--
-- Name: print_job_files; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.print_job_files ENABLE ROW LEVEL SECURITY;

--
-- Name: print_jobs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.print_jobs ENABLE ROW LEVEL SECURITY;

--
-- Name: print_model_versions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.print_model_versions ENABLE ROW LEVEL SECURITY;

--
-- Name: print_models; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.print_models ENABLE ROW LEVEL SECURITY;

--
-- Name: print_part_movements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.print_part_movements ENABLE ROW LEVEL SECURITY;

--
-- Name: print_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.print_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: prospecting_candidates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.prospecting_candidates ENABLE ROW LEVEL SECURITY;

--
-- Name: prospecting_jobs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.prospecting_jobs ENABLE ROW LEVEL SECURITY;

--
-- Name: prospecting_route_stops; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.prospecting_route_stops ENABLE ROW LEVEL SECURITY;

--
-- Name: prospecting_routes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.prospecting_routes ENABLE ROW LEVEL SECURITY;

--
-- Name: prospecting_runs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.prospecting_runs ENABLE ROW LEVEL SECURITY;

--
-- Name: redirects; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.redirects ENABLE ROW LEVEL SECURITY;

--
-- Name: resend_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.resend_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_app_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_app_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_consignment_movements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_consignment_movements ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_consignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_consignments ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_lead_contacts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_lead_contacts ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_lead_locations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_lead_locations ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_leads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_leads ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_opportunities_local; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_opportunities_local ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_product_price_tiers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_product_price_tiers ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_products ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_push_subscriptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_push_subscriptions ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_reps; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_reps ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_sale_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_sale_items ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_sale_tags; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_sale_tags ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_sales; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_sales ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_sync_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_sync_events ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_tasks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_tasks ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_visit_actions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_visit_actions ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_visit_notes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_visit_notes ENABLE ROW LEVEL SECURITY;

--
-- Name: sales_visits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales_visits ENABLE ROW LEVEL SECURITY;

--
-- Name: service_areas; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.service_areas ENABLE ROW LEVEL SECURITY;

--
-- Name: _xpot_migrations service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public._xpot_migrations TO service_role USING (true) WITH CHECK (true);


--
-- Name: ai_generation_logs service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.ai_generation_logs TO service_role USING (true) WITH CHECK (true);


--
-- Name: analytics_event_hits service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.analytics_event_hits TO service_role USING (true) WITH CHECK (true);


--
-- Name: api_tokens service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.api_tokens TO service_role USING (true) WITH CHECK (true);


--
-- Name: app_branding service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.app_branding TO service_role USING (true) WITH CHECK (true);


--
-- Name: attribution_conversions service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.attribution_conversions TO service_role USING (true) WITH CHECK (true);


--
-- Name: auth_access_requests service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.auth_access_requests TO service_role USING (true) WITH CHECK (true);


--
-- Name: auth_google_identities service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.auth_google_identities TO service_role USING (true) WITH CHECK (true);


--
-- Name: auth_phone_codes service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.auth_phone_codes TO service_role USING (true) WITH CHECK (true);


--
-- Name: blog_generation_jobs service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.blog_generation_jobs TO service_role USING (true) WITH CHECK (true);


--
-- Name: blog_post_feedback service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.blog_post_feedback TO service_role USING (true) WITH CHECK (true);


--
-- Name: blog_posts service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.blog_posts TO service_role USING (true) WITH CHECK (true);


--
-- Name: blog_rss_items service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.blog_rss_items TO service_role USING (true) WITH CHECK (true);


--
-- Name: blog_rss_sources service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.blog_rss_sources TO service_role USING (true) WITH CHECK (true);


--
-- Name: blog_settings service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.blog_settings TO service_role USING (true) WITH CHECK (true);


--
-- Name: boards service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.boards TO service_role USING (true) WITH CHECK (true);


--
-- Name: bookings service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.bookings TO service_role USING (true) WITH CHECK (true);


--
-- Name: bootstrap_tasks service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.bootstrap_tasks TO service_role USING (true) WITH CHECK (true);


--
-- Name: brand_guidelines service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.brand_guidelines TO service_role USING (true) WITH CHECK (true);


--
-- Name: chat_integrations service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.chat_integrations TO service_role USING (true) WITH CHECK (true);


--
-- Name: chat_settings service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.chat_settings TO service_role USING (true) WITH CHECK (true);


--
-- Name: company_settings service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.company_settings TO service_role USING (true) WITH CHECK (true);


--
-- Name: content_revisions service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.content_revisions TO service_role USING (true) WITH CHECK (true);


--
-- Name: contract_events service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.contract_events TO service_role USING (true) WITH CHECK (true);


--
-- Name: contracts service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.contracts TO service_role USING (true) WITH CHECK (true);


--
-- Name: conversation_messages service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.conversation_messages TO service_role USING (true) WITH CHECK (true);


--
-- Name: conversations service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.conversations TO service_role USING (true) WITH CHECK (true);


--
-- Name: customer_order_artwork service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.customer_order_artwork TO service_role USING (true) WITH CHECK (true);


--
-- Name: customer_order_deliveries service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.customer_order_deliveries TO service_role USING (true) WITH CHECK (true);


--
-- Name: customer_order_events service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.customer_order_events TO service_role USING (true) WITH CHECK (true);


--
-- Name: customer_order_lines service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.customer_order_lines TO service_role USING (true) WITH CHECK (true);


--
-- Name: customer_order_payments service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.customer_order_payments TO service_role USING (true) WITH CHECK (true);


--
-- Name: customer_order_pieces service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.customer_order_pieces TO service_role USING (true) WITH CHECK (true);


--
-- Name: customer_orders service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.customer_orders TO service_role USING (true) WITH CHECK (true);


--
-- Name: deck_documents service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.deck_documents TO service_role USING (true) WITH CHECK (true);


--
-- Name: deck_revisions service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.deck_revisions TO service_role USING (true) WITH CHECK (true);


--
-- Name: domains service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.domains TO service_role USING (true) WITH CHECK (true);


--
-- Name: downloadable_apps service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.downloadable_apps TO service_role USING (true) WITH CHECK (true);


--
-- Name: estimate_guidelines service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.estimate_guidelines TO service_role USING (true) WITH CHECK (true);


--
-- Name: estimate_views service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.estimate_views TO service_role USING (true) WITH CHECK (true);


--
-- Name: estimates service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.estimates TO service_role USING (true) WITH CHECK (true);


--
-- Name: faqs service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.faqs TO service_role USING (true) WITH CHECK (true);


--
-- Name: form_leads service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.form_leads TO service_role USING (true) WITH CHECK (true);


--
-- Name: forms service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.forms TO service_role USING (true) WITH CHECK (true);


--
-- Name: hub_access_events service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.hub_access_events TO service_role USING (true) WITH CHECK (true);


--
-- Name: hub_lives service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.hub_lives TO service_role USING (true) WITH CHECK (true);


--
-- Name: hub_participants service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.hub_participants TO service_role USING (true) WITH CHECK (true);


--
-- Name: hub_registrations service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.hub_registrations TO service_role USING (true) WITH CHECK (true);


--
-- Name: integration_checks service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.integration_checks TO service_role USING (true) WITH CHECK (true);


--
-- Name: integration_deliveries service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.integration_deliveries TO service_role USING (true) WITH CHECK (true);


--
-- Name: integration_settings service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.integration_settings TO service_role USING (true) WITH CHECK (true);


--
-- Name: landing_page_contents service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.landing_page_contents TO service_role USING (true) WITH CHECK (true);


--
-- Name: lead_customer_contacts service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.lead_customer_contacts TO service_role USING (true) WITH CHECK (true);


--
-- Name: live_sessions service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.live_sessions TO service_role USING (true) WITH CHECK (true);


--
-- Name: mcp_audit_logs service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.mcp_audit_logs TO service_role USING (true) WITH CHECK (true);


--
-- Name: mcp_oauth_clients service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.mcp_oauth_clients TO service_role USING (true) WITH CHECK (true);


--
-- Name: mcp_oauth_codes service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.mcp_oauth_codes TO service_role USING (true) WITH CHECK (true);


--
-- Name: mcp_oauth_tokens service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.mcp_oauth_tokens TO service_role USING (true) WITH CHECK (true);


--
-- Name: mcp_tokens service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.mcp_tokens TO service_role USING (true) WITH CHECK (true);


--
-- Name: notification_templates service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.notification_templates TO service_role USING (true) WITH CHECK (true);


--
-- Name: oauth_codes service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.oauth_codes TO service_role USING (true) WITH CHECK (true);


--
-- Name: organization_audit_log service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.organization_audit_log TO service_role USING (true) WITH CHECK (true);


--
-- Name: organization_links service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.organization_links TO service_role USING (true) WITH CHECK (true);


--
-- Name: organization_memberships service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.organization_memberships TO service_role USING (true) WITH CHECK (true);


--
-- Name: organizations service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.organizations TO service_role USING (true) WITH CHECK (true);


--
-- Name: pages service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.pages TO service_role USING (true) WITH CHECK (true);


--
-- Name: portfolio_services service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.portfolio_services TO service_role USING (true) WITH CHECK (true);


--
-- Name: presentation_views service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.presentation_views TO service_role USING (true) WITH CHECK (true);


--
-- Name: presentations service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.presentations TO service_role USING (true) WITH CHECK (true);


--
-- Name: print_job_files service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.print_job_files TO service_role USING (true) WITH CHECK (true);


--
-- Name: print_jobs service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.print_jobs TO service_role USING (true) WITH CHECK (true);


--
-- Name: print_model_versions service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.print_model_versions TO service_role USING (true) WITH CHECK (true);


--
-- Name: print_models service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.print_models TO service_role USING (true) WITH CHECK (true);


--
-- Name: print_part_movements service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.print_part_movements TO service_role USING (true) WITH CHECK (true);


--
-- Name: print_requests service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.print_requests TO service_role USING (true) WITH CHECK (true);


--
-- Name: prospecting_candidates service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.prospecting_candidates TO service_role USING (true) WITH CHECK (true);


--
-- Name: prospecting_jobs service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.prospecting_jobs TO service_role USING (true) WITH CHECK (true);


--
-- Name: prospecting_route_stops service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.prospecting_route_stops TO service_role USING (true) WITH CHECK (true);


--
-- Name: prospecting_routes service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.prospecting_routes TO service_role USING (true) WITH CHECK (true);


--
-- Name: prospecting_runs service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.prospecting_runs TO service_role USING (true) WITH CHECK (true);


--
-- Name: redirects service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.redirects TO service_role USING (true) WITH CHECK (true);


--
-- Name: resend_settings service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.resend_settings TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_app_settings service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_app_settings TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_consignment_movements service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_consignment_movements TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_consignments service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_consignments TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_lead_contacts service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_lead_contacts TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_lead_locations service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_lead_locations TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_leads service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_leads TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_opportunities_local service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_opportunities_local TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_product_price_tiers service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_product_price_tiers TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_products service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_products TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_push_subscriptions service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_push_subscriptions TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_reps service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_reps TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_sale_items service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_sale_items TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_sale_tags service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_sale_tags TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_sales service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_sales TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_sync_events service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_sync_events TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_tasks service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_tasks TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_visit_actions service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_visit_actions TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_visit_notes service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_visit_notes TO service_role USING (true) WITH CHECK (true);


--
-- Name: sales_visits service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sales_visits TO service_role USING (true) WITH CHECK (true);


--
-- Name: service_areas service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.service_areas TO service_role USING (true) WITH CHECK (true);


--
-- Name: sessions service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.sessions TO service_role USING (true) WITH CHECK (true);


--
-- Name: system_events service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.system_events TO service_role USING (true) WITH CHECK (true);


--
-- Name: system_heartbeats service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.system_heartbeats TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_acquisition_lines service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_acquisition_lines TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_acquisition_units service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_acquisition_units TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_acquisitions service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_acquisitions TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_batches service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_batches TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_destination_history service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_destination_history TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_direct_writes service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_direct_writes TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_events service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_events TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_journey_entries service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_journey_entries TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_kit_items service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_kit_items TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_kits service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_kits TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_plans service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_plans TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_provisioning_devices service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_provisioning_devices TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_provisioning_events service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_provisioning_events TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_provisioning_jobs service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_provisioning_jobs TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_showcase_items service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_showcase_items TO service_role USING (true) WITH CHECK (true);


--
-- Name: tag_stock_movements service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tag_stock_movements TO service_role USING (true) WITH CHECK (true);


--
-- Name: tags service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tags TO service_role USING (true) WITH CHECK (true);


--
-- Name: telegram_settings service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.telegram_settings TO service_role USING (true) WITH CHECK (true);


--
-- Name: tenants service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.tenants TO service_role USING (true) WITH CHECK (true);


--
-- Name: translations service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.translations TO service_role USING (true) WITH CHECK (true);


--
-- Name: twilio_settings service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.twilio_settings TO service_role USING (true) WITH CHECK (true);


--
-- Name: user_tenants service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.user_tenants TO service_role USING (true) WITH CHECK (true);


--
-- Name: users service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.users TO service_role USING (true) WITH CHECK (true);


--
-- Name: vcards service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.vcards TO service_role USING (true) WITH CHECK (true);


--
-- Name: visitor_sessions service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.visitor_sessions TO service_role USING (true) WITH CHECK (true);


--
-- Name: whiteboards service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.whiteboards TO service_role USING (true) WITH CHECK (true);


--
-- Name: xphere_integrations service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.xphere_integrations TO service_role USING (true) WITH CHECK (true);


--
-- Name: xphere_settings service_role_all_access; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY service_role_all_access ON public.xphere_settings TO service_role USING (true) WITH CHECK (true);


--
-- Name: sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: system_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.system_events ENABLE ROW LEVEL SECURITY;

--
-- Name: system_heartbeats; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.system_heartbeats ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_acquisition_lines; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_acquisition_lines ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_acquisition_units; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_acquisition_units ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_acquisitions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_acquisitions ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_batches; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_batches ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_destination_history; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_destination_history ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_direct_writes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_direct_writes ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_events ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_journey_entries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_journey_entries ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_kit_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_kit_items ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_kits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_kits ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_provisioning_devices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_provisioning_devices ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_provisioning_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_provisioning_events ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_provisioning_jobs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_provisioning_jobs ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_showcase_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_showcase_items ENABLE ROW LEVEL SECURITY;

--
-- Name: tag_stock_movements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tag_stock_movements ENABLE ROW LEVEL SECURITY;

--
-- Name: tags; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;

--
-- Name: telegram_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.telegram_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: analytics_event_hits tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.analytics_event_hits USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: blog_posts tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.blog_posts USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: bookings tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.bookings USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: chat_integrations tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.chat_integrations USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: chat_settings tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.chat_settings USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: company_settings tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.company_settings USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: conversation_messages tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.conversation_messages USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: conversations tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.conversations USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: faqs tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.faqs USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: form_leads tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.form_leads USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: integration_settings tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.integration_settings USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: service_areas tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.service_areas USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: twilio_settings tenant_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY tenant_isolation ON public.twilio_settings USING (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer))) WITH CHECK (((tenant_id IS NOT NULL) AND (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::integer)));


--
-- Name: tenants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;

--
-- Name: translations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.translations ENABLE ROW LEVEL SECURITY;

--
-- Name: twilio_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.twilio_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: user_tenants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.user_tenants ENABLE ROW LEVEL SECURITY;

--
-- Name: users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

--
-- Name: vcards; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.vcards ENABLE ROW LEVEL SECURITY;

--
-- Name: visitor_sessions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.visitor_sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: whiteboards; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.whiteboards ENABLE ROW LEVEL SECURITY;

--
-- Name: xphere_integrations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.xphere_integrations ENABLE ROW LEVEL SECURITY;

--
-- Name: xphere_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.xphere_settings ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--


