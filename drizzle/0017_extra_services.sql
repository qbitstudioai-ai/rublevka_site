INSERT INTO public.cms_site_documents (key, draft, published)
VALUES (
  'dop-uslugi',
  '{"photo":"","categories":[]}'::jsonb,
  '{"photo":"","categories":[]}'::jsonb
)
ON CONFLICT (key) DO NOTHING;
