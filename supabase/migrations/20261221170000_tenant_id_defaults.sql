-- The live database still has the mandatory tenant_id columns of the retired
-- multi-tenant model, but this single-site app no longer writes them, so new
-- FAQs, blog posts, chat conversations and settings rows were rejected.
-- Additive: a default for new rows only. Existing rows are not touched.
DO $$
DECLARE
  tab text;
BEGIN
  FOREACH tab IN ARRAY ARRAY[
    'analytics_event_hits', 'blog_posts', 'bookings', 'chat_integrations', 'chat_settings',
    'company_settings', 'conversation_messages', 'conversations', 'faqs', 'form_leads',
    'integration_settings', 'service_areas', 'twilio_settings'
  ] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = tab AND column_name = 'tenant_id'
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN tenant_id SET DEFAULT 1', tab);
    END IF;
  END LOOP;
END $$;
