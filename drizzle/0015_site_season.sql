-- Initial automatic setting preserves the calendar-driven staging presentation.
INSERT INTO public.cms_site_documents (key, draft, published)
VALUES ('season', '{"mode":"auto"}'::jsonb, '{"mode":"auto"}'::jsonb)
ON CONFLICT (key) DO NOTHING;
