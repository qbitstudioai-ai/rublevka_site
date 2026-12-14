#!/usr/bin/env bash
set -euo pipefail
umask 077
backup=$(realpath "${1:?Usage: verify-backup.sh SNAPSHOT_DIRECTORY}")
[[ $backup == /opt/rublevka-staging-backups/* && -f $backup/SHA256SUMS ]]
config=/opt/rublevka-staging-config
export RUBLEVKA_RELEASE
RUBLEVKA_RELEASE=$(cat /opt/rublevka-staging/current-commit)
compose() { docker compose -f "$config/compose.yml" "$@"; }
(cd "$backup" && sha256sum --check SHA256SUMS)
scratch=rublevka_restore_$(openssl rand -hex 6)
manifest=$(mktemp)
created=false
cleanup() {
    rm -f -- "$manifest"
    if "$created"; then
        compose exec -T db dropdb -U rublevka_bootstrap --if-exists "$scratch" < /dev/null
    fi
}
trap cleanup EXIT
compose exec -T db createdb -U rublevka_bootstrap -T template0 "$scratch" < /dev/null
created=true
compose exec -T db pg_restore -U rublevka_bootstrap --exit-on-error -d "$scratch" < "$backup/postgres.dump"
query() { compose exec -T db psql -XAtq -v ON_ERROR_STOP=1 -U rublevka_bootstrap "$scratch" "$@"; }
query -c 'select count(*) from cms_site_documents' -c 'select count(*) from rublevka_n8n.routes' < /dev/null
query > "$manifest" <<'SQL'
select substr(item->>'src', 2)
from cms_site_documents, jsonb_array_elements(published->'items') as item
where key = 'media' and item->>'src' like '/cms-media/%';

-- A backup from before BLOG-01.2 has none of these tables.
select to_regclass('public.cms_blog_media') is not null
    or to_regclass('public.cms_blog_notes') is not null
    or to_regclass('public.cms_blog_history') is not null as has_blog \gset
\if :has_blog
with snapshots(content) as (
    select draft from public.cms_blog_notes
    union all select published from public.cms_blog_notes
    union all select snapshot from public.cms_blog_history
), refs(id) as (
    select content #>> '{cover,id}' from snapshots where jsonb_typeof(content->'cover') = 'object'
    union all
    select photo->>'id' from snapshots, jsonb_array_elements(content->'gallery') as photo
    union all
    select block #>> '{photo,id}'
    from snapshots, jsonb_array_elements(content->'blocks') as block where block->>'kind' = 'photo'
    union all
    select unnest(published_media)::text from public.cms_blog_notes
)
select '!unregistered-blog-photo'
where exists (
    select from refs where not exists (select from public.cms_blog_media where cms_blog_media.id::text = refs.id)
);
select 'cms-media/blog/' || name from public.cms_blog_media;
\endif
SQL
python3 - "$backup/events.sqlite" "$backup/media-config.tar.gz" "$manifest" <<'PY'
import hashlib
import json
import re
import sqlite3
import sys
import tarfile
from pathlib import Path

with sqlite3.connect(Path(sys.argv[1]).as_uri() + "?mode=ro", uri=True) as db:
    if db.execute("pragma quick_check").fetchone() != ("ok",):
        sys.exit("SQLite snapshot did not pass quick_check")
    if db.execute("select count(*) from events").fetchone()[0] <= 0:
        sys.exit("SQLite snapshot contains no events")
    event_media = {row[0][7:] for table, column in (
        ("events", "hero_image"), ("activities", "card_image"), ("activity_images", "image_path"),
        ("app_settings", "payment_qr_image"), ("app_settings", "community_qr_image"),
    ) for row in db.execute(f"select {column} from {table} where {column} like 'upload:%'")}
    if any(column[1] == "hero_gallery" for column in db.execute("pragma table_info(events)")):
        for (gallery,) in db.execute("select hero_gallery from events"):
            event_media.update(ref[7:] for ref in json.loads(gallery) if isinstance(ref, str) and ref.startswith("upload:"))
    print("SQLite restored snapshot is readable")

cms_media = set(Path(sys.argv[3]).read_text(encoding="utf-8").splitlines())
if "!unregistered-blog-photo" in cms_media:
    sys.exit("A restored blog revision references a photograph absent from the media registry")
blog_media = {name for name in cms_media if name.startswith("cms-media/blog/")}
if any(not re.fullmatch(r"cms-media/blog/[a-f0-9]{64}\.webp", name) for name in blog_media):
    sys.exit("The restored blog media registry contains an invalid filename")

required = {"rublevka-staging-config/site.env", "cms-media", "events/uploads"}
media_paths = cms_media | {"events/uploads/" + name for name in event_media}
pending = media_paths.copy()
with tarfile.open(sys.argv[2], "r|gz") as archive:
    for entry in archive:
        required.discard(entry.name)
        if entry.name not in media_paths:
            continue
        if entry.name not in pending:
            sys.exit(f"Duplicate archive media: {entry.name}")
        if not entry.isfile() or not entry.size:
            sys.exit(f"Archive media is not a nonempty regular file: {entry.name}")
        with archive.extractfile(entry) as media:
            first = media.read(1)
            if not first:
                sys.exit(f"Archive media is empty: {entry.name}")
            if entry.name in blog_media:
                digest = hashlib.sha256(first)
                for chunk in iter(lambda: media.read(1024 * 1024), b""):
                    digest.update(chunk)
                if digest.hexdigest() != Path(entry.name).stem:
                    sys.exit(f"Blog photograph digest mismatch: {entry.name}")
        pending.remove(entry.name)

if pending or required:
    sys.exit(f"Missing archive file: {min(pending | required)}")
print(f"Archived media references and configuration are readable ({len(blog_media)} blog photographs)")
PY
