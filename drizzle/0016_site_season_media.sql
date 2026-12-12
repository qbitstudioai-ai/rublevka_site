INSERT INTO public.cms_site_documents (key, draft, published)
VALUES ('season-media', '{}'::jsonb, '{}'::jsonb)
ON CONFLICT (key) DO NOTHING;
