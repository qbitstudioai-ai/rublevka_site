-- Input: cms05_archive(document jsonb) in this session and psql variable restore.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
CREATE TEMP TABLE cms05_rollback_mode (restoring boolean NOT NULL) ON COMMIT DROP;
INSERT INTO cms05_rollback_mode VALUES (:'restore'::boolean);

CREATE OR REPLACE FUNCTION pg_temp.cms05_project(guide jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE STRICT AS $projection$
DECLARE
  items jsonb;
  legacy constant jsonb :=
    '[{"id":"room","room":"room"},{"id":"cottage","room":"cottage"},
      {"id":"bedrooms","room":"bedrooms"},{"id":"family","room":"family"}]';
BEGIN
  IF jsonb_typeof(guide->'items') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid lodging edition in CMS-05 archive';
  END IF;
  SELECT coalesce(jsonb_agg(item ORDER BY position), '[]'::jsonb) INTO items
    FROM jsonb_array_elements(guide->'items') WITH ORDINALITY AS entry(item, position)
    WHERE (item->>'id', item->>'room') IS DISTINCT FROM ('dom-banya', 'dom-banya');
  IF NOT items @> legacy
      OR NOT (jsonb_array_length(items) = 4 OR
        (jsonb_array_length(items) = 5 AND items @> '[{"id":"modular","room":"modular"}]'))
      OR jsonb_array_length(guide->'items') - jsonb_array_length(items) > 1
      OR (jsonb_array_length(items) = 4 AND items IS DISTINCT FROM guide->'items') THEN
    RAISE EXCEPTION 'Unexpected lodging categories in CMS-05 archive';
  END IF;
  RETURN jsonb_set(guide, '{items}', items);
END;
$projection$;

DO $rollback$
DECLARE
  original jsonb;
  projected jsonb;
  present jsonb;
  expected jsonb;
  target jsonb;
  restoring boolean;
BEGIN
  SELECT mode.restoring INTO STRICT restoring FROM cms05_rollback_mode AS mode;
  SELECT document INTO STRICT original FROM cms05_archive;
  IF original->>'key' IS DISTINCT FROM 'prozhivanie'
      OR jsonb_typeof(original->'draft') IS DISTINCT FROM 'object'
      OR jsonb_typeof(original->'published') IS DISTINCT FROM 'object'
      OR coalesce(jsonb_typeof(original->'previous'), '') NOT IN ('object', 'null') THEN
    RAISE EXCEPTION 'Expected the complete prozhivanie row';
  END IF;
  projected := original || jsonb_build_object(
    'draft', pg_temp.cms05_project(original->'draft'),
    'published', pg_temp.cms05_project(original->'published'),
    'previous', pg_temp.cms05_project(NULLIF(original->'previous', 'null'::jsonb))
  );
  expected := CASE WHEN restoring THEN projected ELSE original END;
  target := CASE WHEN restoring THEN original ELSE projected END;
  SELECT to_jsonb(d) INTO STRICT present FROM public.cms_site_documents AS d
    WHERE key = 'prozhivanie' FOR UPDATE;
  IF present IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Lodging changed since the snapshot or rollback; no data was written';
  END IF;
  IF target IS DISTINCT FROM present THEN
    UPDATE public.cms_site_documents
      SET draft = target->'draft', published = target->'published',
          previous = NULLIF(target->'previous', 'null'::jsonb)
      WHERE key = 'prozhivanie';
  END IF;
END;
$rollback$;
COMMIT;
