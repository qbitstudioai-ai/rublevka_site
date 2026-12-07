-- Input: cms01_archive(document jsonb) in this session and psql variable restore.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
CREATE TEMP TABLE cms01_rollback_mode (restoring boolean NOT NULL) ON COMMIT DROP;
INSERT INTO cms01_rollback_mode VALUES (:'restore'::boolean);

CREATE OR REPLACE FUNCTION pg_temp.cms01_project(guide jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE STRICT AS $projection$
  SELECT CASE WHEN guide->'items' @> '[{"id":"modular"}]'::jsonb THEN
    jsonb_set(guide, '{items}', (
      SELECT jsonb_agg(
        CASE WHEN item ? 'lodging' THEN
          jsonb_set(item, '{lodging}',
            ((item->'lodging') - ARRAY['capacity', 'standardCapacity', 'maximumCapacity',
              'extraBeds', 'extraBedPriceRub', 'unitCount']) ||
            CASE WHEN item->'lodging' ? 'standardCapacity'
              THEN jsonb_build_object('capacity', item->'lodging'->'standardCapacity')
              ELSE '{}'::jsonb
            END)
        ELSE item END ORDER BY position)
      FROM jsonb_array_elements(guide->'items') WITH ORDINALITY AS entry(item, position)
      WHERE item->>'id' <> 'modular'
    ))
  ELSE guide END;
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
  SELECT mode.restoring INTO STRICT restoring FROM cms01_rollback_mode AS mode;
  SELECT document INTO STRICT original FROM cms01_archive;
  IF original->>'key' IS DISTINCT FROM 'prozhivanie' THEN
    RAISE EXCEPTION 'The archive must contain the prozhivanie row';
  END IF;
  projected := original || jsonb_build_object(
    'draft', pg_temp.cms01_project(original->'draft'),
    'published', pg_temp.cms01_project(original->'published'),
    'previous', pg_temp.cms01_project(NULLIF(original->'previous', 'null'::jsonb))
  );
  IF EXISTS (
    SELECT FROM jsonb_each(projected) AS edition(key, guide)
    WHERE (key IN ('draft', 'published') OR (key = 'previous' AND guide <> 'null'::jsonb))
      AND (
        jsonb_array_length(guide->'items') IS DISTINCT FROM 4 OR
        NOT (guide->'items' @> '[{"id":"room","room":"room"},{"id":"cottage","room":"cottage"},{"id":"bedrooms","room":"bedrooms"},{"id":"family","room":"family"}]'::jsonb)
      )
  ) THEN
    RAISE EXCEPTION 'The projected archive does not contain the four legacy categories';
  END IF;

  expected := CASE WHEN restoring THEN projected ELSE original END;
  target := CASE WHEN restoring THEN original ELSE projected END;
  SELECT to_jsonb(d) INTO STRICT present FROM public.cms_site_documents AS d
    WHERE key = 'prozhivanie' FOR UPDATE;
  IF present IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Lodging changed since the snapshot or rollback; no data was written';
  END IF;

  UPDATE public.cms_site_documents
    SET draft = target->'draft', published = target->'published',
        previous = NULLIF(target->'previous', 'null'::jsonb)
    WHERE key = 'prozhivanie';
END;
$rollback$;
COMMIT;
