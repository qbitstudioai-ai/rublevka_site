import { fitsMapSource, mapSizeError, seasonalMediaIds, type SeasonMedia } from "@/content/season-media";
import { extraServicesKey, extraServicesSearchTitle } from "@/content/extra-services";
import { eq, sql } from "drizzle-orm";
import { db } from "../events/db";
import { cmsSiteStaff } from "./auth-schema";
import { searchMetadata } from "../../../events-original/lib/shared/search-metadata";
import { siteDefaults } from "./defaults";
import { cmsImageMetadata, hasCmsImage } from "./image";
import {
  CmsError,
  assertPartnerDirections,
  hasSiteKey,
  parseSiteData,
  photoReferences,
  type CmsDocumentData,
  type CmsDocumentKey,
  type SiteData,
  type SiteKey,
} from "./model";
import {
  cmsSiteContentAudit,
  cmsSiteDocumentMediaDrafts,
  cmsSiteDocuments,
} from "./schema";

export { CmsError } from "./model";

type DocumentRow = typeof cmsSiteDocuments.$inferSelect;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type MediaOwner = Exclude<SiteKey, "media"> | "season-media";
type Change = "save" | "submit" | "publish" | "restore";

function requireDocument(
  row: DocumentRow | undefined,
): asserts row is DocumentRow {
  if (!row) {
    throw new CmsError(
      "Документ не найден. Выполните первоначальный импорт контента.",
    );
  }
}

export async function seedSiteContent() {
  const records = Object.entries(siteDefaults).map<typeof cmsSiteDocuments.$inferInsert>(([key, value]) => {
    if (!hasSiteKey(key)) throw new CmsError("Неизвестный раздел CMS.");
    const content = parseSiteData(key, value);
    return { key, draft: content, published: content };
  });
  const rows = await db
    .insert(cmsSiteDocuments)
    .values(records)
    .onConflictDoNothing()
    .returning({ key: cmsSiteDocuments.key });
  return rows.length;
}

// Keep assistant-only text out of public queries and their serialized page props.
const publicDocument = sql<unknown>`
  CASE
    WHEN ${cmsSiteDocuments.key} = 'contacts' THEN
      ${cmsSiteDocuments.published} #- '{guestInformation,assistantKnowledge}' #- '{guestInformation,restaurantAssistantKnowledge}'
    WHEN ${cmsSiteDocuments.key} = ${extraServicesKey} THEN
      jsonb_set(${cmsSiteDocuments.published} - 'assistantKnowledge', '{categories}', COALESCE((
        SELECT jsonb_agg(jsonb_set(category, '{services}', COALESCE((
          SELECT jsonb_agg(service - 'assistantKnowledge' ORDER BY service_position)
          FROM jsonb_array_elements(category->'services') WITH ORDINALITY AS services(service, service_position)
        ), '[]'::jsonb)) ORDER BY category_position)
        FROM jsonb_array_elements(${cmsSiteDocuments.published}->'categories') WITH ORDINALITY AS categories(category, category_position)
      ), '[]'::jsonb))
    WHEN ${cmsSiteDocuments.key} <> 'media' AND jsonb_typeof(${cmsSiteDocuments.published}->'items') = 'array' THEN
      jsonb_set(${cmsSiteDocuments.published} - 'assistantKnowledge', '{items}',
        COALESCE((SELECT jsonb_agg(item - 'assistantKnowledge' ORDER BY position)
          FROM jsonb_array_elements(${cmsSiteDocuments.published}->'items') WITH ORDINALITY AS entry(item, position)), '[]'::jsonb))
    ELSE ${cmsSiteDocuments.published}
  END
`;

export async function readPublished<K extends CmsDocumentKey>(
  key: K,
  publicOnly = false,
): Promise<CmsDocumentData[K]> {
  const [row] = await db
    .select({ published: publicOnly ? publicDocument : cmsSiteDocuments.published })
    .from(cmsSiteDocuments)
    .where(eq(cmsSiteDocuments.key, key));
  if (!row) throw new CmsError("Опубликованный документ CMS отсутствует.");
  return parseSiteData(key, row.published);
}

export async function readDocument<K extends CmsDocumentKey>(key: K) {
  const [row] = await db
    .select()
    .from(cmsSiteDocuments)
    .where(eq(cmsSiteDocuments.key, key));
  requireDocument(row);

  return {
    key,
    draft: parseSiteData(key, row.draft),
    published: parseSiteData(key, row.published),
    revision: row.revision,
    state: row.state,
    publishedAt: row.publishedAt,
    previousAt: row.previousAt,
    updatedAt: row.updatedAt,
    hasPrevious: row.previous !== null,
  };
}

export async function readPublishedSite(knowledgeKey?: SiteKey): Promise<SiteData> {
  const rows = await db
    .select({
      key: cmsSiteDocuments.key,
      published: knowledgeKey
        ? sql<unknown>`CASE WHEN ${cmsSiteDocuments.key} = ${knowledgeKey} THEN ${cmsSiteDocuments.published} ELSE ${publicDocument} END`
        : publicDocument,
    })
    .from(cmsSiteDocuments);
  const byKey = new Map(rows.map((row) => [row.key, row.published]));
  return Object.fromEntries(
    Object.keys(siteDefaults).map((key) => {
      if (!hasSiteKey(key) || !byKey.has(key))
        throw new CmsError("Опубликованный документ CMS отсутствует.");
      return [key, parseSiteData(key, byKey.get(key))];
    }),
  ) as SiteData;
}

export async function listDocuments() {
  return db
    .select({
      key: cmsSiteDocuments.key,
      revision: cmsSiteDocuments.revision,
      state: cmsSiteDocuments.state,
      publishedAt: cmsSiteDocuments.publishedAt,
      updatedAt: cmsSiteDocuments.updatedAt,
    })
    .from(cmsSiteDocuments);
}

function checkSeasonMedia(value: SeasonMedia, media: SiteData["media"]) {
  const available = new Map(media.items.map((item) => [item.id, item]));
  for (const id of seasonalMediaIds(value)) {
    if (!available.has(id)) throw new CmsError("Выбранное сезонное изображение отсутствует в медиатеке.");
  }
  for (const id of Object.values(value.map ?? {})) {
    if (!fitsMapSource(available.get(id)!)) throw new CmsError(mapSizeError);
  }
}

async function checkPublication(
  tx: Transaction,
  key: CmsDocumentKey,
  content: CmsDocumentData[CmsDocumentKey],
) {
  if (key === "season" || key === "guest-contact") return;
  const all = await tx
    .select({
      key: cmsSiteDocuments.key,
      published: cmsSiteDocuments.published,
      previous: cmsSiteDocuments.previous,
    })
    .from(cmsSiteDocuments);
  const published = Object.fromEntries(
    all.map((row) => [row.key, row.published]),
  ) as Partial<SiteData>;
  const currentMedia = published.media;
  Object.assign(published, { [key]: content });
  if (!published.media) throw new CmsError("Медиатека CMS отсутствует.");

  if (key === "season-media") {
    checkSeasonMedia(content as SeasonMedia, published.media);
    return;
  }

  if (key === "media") {
    const seasonal = all.find((row) => row.key === "season-media");
    for (const value of [seasonal?.published, seasonal?.previous]) {
      if (value) checkSeasonMedia(parseSiteData("season-media", value), published.media);
    }
    const uploads = published.media.items.filter((item) =>
      item.src.startsWith("/cms-media/"),
    );
    const present = await Promise.all(
      uploads.map((item) => hasCmsImage(item.src.slice("/cms-media/".length))),
    );
    if (present.includes(false))
      throw new CmsError(
        "Часть загруженных файлов отсутствует. Загрузите фотографии повторно.",
      );
    const metadata = await Promise.all(
      uploads.map((item) =>
        cmsImageMetadata(item.src.slice("/cms-media/".length)),
      ),
    );
    if (
      metadata.some(
        (value, index) =>
          !value ||
          value.width !== uploads[index].width ||
          value.height !== uploads[index].height,
      )
    ) {
      throw new CmsError(
        "Размеры файла фотографии не совпадают с данными медиатеки. Загрузите фотографию повторно.",
      );
    }
  }
  const media = new Set(published.media.items.map((item) => item.id));
  if (
    key === "media" &&
    currentMedia?.items.some((item) => !media.has(item.id))
  ) {
    throw new CmsError(
      "Сохраните ранее опубликованные фотографии для восстановления предыдущих версий.",
    );
  }
  const titles = new Set<string>();
  for (const documentKey of Object.keys(siteDefaults)) {
    if (
      !hasSiteKey(documentKey) ||
      documentKey === "contacts" ||
      documentKey === "media"
    )
      continue;
    const data = published[documentKey];
    if (!data) throw new CmsError("Опубликованный раздел CMS отсутствует.");
    const title = ("title" in data ? searchMetadata(data.seo, data).title : extraServicesSearchTitle)
      .toLocaleLowerCase("ru-RU");
    if (titles.has(title))
      throw new CmsError("SEO-заголовок уже используется на другой странице.");
    titles.add(title);
    if (photoReferences(documentKey, data).some((ref) => !media.has(ref))) {
      throw new CmsError(
        "Сначала опубликуйте выбранные фотографии. Фотографии, используемые на сайте, должны оставаться в медиатеке.",
      );
    }
  }
}

function assertStableItems(
  key: CmsDocumentKey,
  before: CmsDocumentData[CmsDocumentKey],
  after: CmsDocumentData[CmsDocumentKey],
) {
  if (key === "season" || key === "season-media" || key === "guest-contact") return;
  if (key === "partnery") {
    assertPartnerDirections(before as SiteData["partnery"], after as SiteData["partnery"]);
    return;
  }
  if (key === "book" || key === "media" || key === "contacts" || key === "blog" || key === extraServicesKey) return;
  const existing = new Set(
    (before as SiteData[typeof key]).items.map((item) => item.id),
  );
  const newIds = new Set(
    (after as SiteData[typeof key]).items.map((item) => item.id),
  );
  if ([...existing].some((id) => !newIds.has(id))) {
    throw new CmsError(
      "Сохраните идентификаторы существующих объектов. Чтобы убрать карточку с сайта, снимите её с публикации.",
    );
  }
}

async function change(
  key: CmsDocumentKey,
  revision: number,
  actorId: string,
  action: Change,
  input?: unknown,
) {
  return db.transaction(async (tx) => {
    const publication = action === "publish" || action === "restore";
    if (publication) {
      // Serialise publication across documents to enforce unique SEO titles and media references.
      await tx.execute(sql`select pg_advisory_xact_lock(6217417, 1)`);
    }

    const [actor] = await tx
      .select({ role: cmsSiteStaff.role, active: cmsSiteStaff.active })
      .from(cmsSiteStaff)
      .where(eq(cmsSiteStaff.id, actorId))
      .for("share");
    if (!actor?.active || ((publication || key === "season" || key === "season-media") && actor.role !== "admin")) {
      throw new CmsError("У этой учётной записи нет прав на действие.");
    }

    const [row] = await tx
      .select()
      .from(cmsSiteDocuments)
      .where(eq(cmsSiteDocuments.key, key))
      .for("update");
    requireDocument(row);
    if (row.revision !== revision) {
      throw new CmsError(
        "Документ изменился в другом окне. Обновите страницу перед сохранением.",
      );
    }

    const now = new Date();
    const next: Partial<DocumentRow> = {
      revision: row.revision + 1,
      updatedAt: now,
    };
    if (action === "save") {
      const data = parseSiteData(key, input, {
        allowLegacyBook: false, allowLegacyLodging: false, validateLodgingCounts: true,
      });
      assertStableItems(key, row.draft, data);
      next.draft = data;
      next.state = "draft";
    } else if (action === "submit") {
      if (row.state !== "draft")
        throw new CmsError("Для проверки нужен сохранённый черновик.");
      next.state = "review";
    } else {
      if (action === "publish" && row.state === "published") {
        throw new CmsError("Сначала сохраните изменения как черновик.");
      }
      if (action === "restore" && row.previous === null) {
        throw new CmsError("Предыдущая опубликованная версия отсутствует.");
      }

      let content = parseSiteData(
        key,
        action === "publish" ? row.draft : row.previous,
        { validateLodgingCounts: action === "publish", publishing: true },
      );
      if (action === "restore" && key === "media") {
        // Already published IDs can be used by other documents and previous versions.
        const old = content as SiteData["media"];
        const current = parseSiteData("media", row.published);
        const known = new Set(old.items.map((item) => item.id));
        content = {
          items: [
            ...old.items,
            ...current.items.filter((item) => !known.has(item.id)),
          ],
        };
      }
      const hasPendingDraft = action === "restore" && row.state !== "published";
      await checkPublication(tx, key, content);
      Object.assign(next, {
        draft: hasPendingDraft ? row.draft : content,
        published: content,
        previous: row.published,
        previousAt: row.publishedAt,
        publishedAt: now,
        state: hasPendingDraft ? row.state : "published",
      } satisfies Partial<DocumentRow>);
    }

    const [updated] = await tx
      .update(cmsSiteDocuments)
      .set(next)
      .where(eq(cmsSiteDocuments.key, key))
      .returning({ revision: cmsSiteDocuments.revision });
    await tx.insert(cmsSiteContentAudit).values({
      actorId,
      documentKey: key,
      action,
      revision: updated.revision,
    });
    if (key === "media" && (action === "publish" || action === "restore")) {
      // Publishing the media document publishes every pending asset at once,
      // so no page may keep pointing at an obsolete media revision.
      await tx.delete(cmsSiteDocumentMediaDrafts);
    }
    return { ...updated, mediaRevision: undefined };
  });
}

export type RelatedMediaChange = {
  revision: number;
  input?: SiteData["media"];
};

async function changeRelated(
  key: MediaOwner,
  revision: number,
  actorId: string,
  action: Exclude<Change, "restore">,
  input: unknown,
  relatedMedia: RelatedMediaChange,
) {
  return db.transaction(async (tx) => {
    const publication = action === "publish";
    if (publication) {
      await tx.execute(sql`select pg_advisory_xact_lock(6217417, 1)`);
    }

    const [actor] = await tx
      .select({ role: cmsSiteStaff.role, active: cmsSiteStaff.active })
      .from(cmsSiteStaff)
      .where(eq(cmsSiteStaff.id, actorId))
      .for("share");
    if (!actor?.active || ((publication || key === "season-media") && actor.role !== "admin")) {
      throw new CmsError("У этой учётной записи нет прав на действие.");
    }

    const lock = async (documentKey: MediaOwner | "media", expectedRevision: number) => {
      const [row] = await tx
        .select()
        .from(cmsSiteDocuments)
        .where(eq(cmsSiteDocuments.key, documentKey))
        .for("update");
      requireDocument(row);
      if (row.revision !== expectedRevision) {
        throw new CmsError(
          "Документ изменился в другом окне. Обновите страницу перед сохранением.",
        );
      }
      return row;
    };

    // Always lock media first so every coupled operation uses the same order.
    const mediaRow = await lock("media", relatedMedia.revision);
    const contentRow = await lock(key, revision);

    const apply = async (
      documentKey: MediaOwner | "media",
      row: DocumentRow,
      documentInput: unknown,
    ) => {
      const now = new Date();
      const next: Partial<DocumentRow> = {
        revision: row.revision + 1,
        updatedAt: now,
      };
      if (action === "save") {
        const data = parseSiteData(documentKey, documentInput, {
          allowLegacyBook: false,
          allowLegacyLodging: false,
          validateLodgingCounts: true,
        });
        assertStableItems(documentKey, row.draft, data);
        next.draft = data;
        next.state = "draft";
      } else if (action === "submit") {
        if (row.state !== "draft") {
          throw new CmsError(
            "Для проверки нужен сохранённый черновик.",
          );
        }
        next.state = "review";
      } else {
        if (row.state === "published") {
          throw new CmsError(
            "Сначала сохраните изменения как черновик.",
          );
        }
        const content = parseSiteData(documentKey, row.draft, { validateLodgingCounts: true, publishing: true });
        await checkPublication(tx, documentKey, content);
        Object.assign(next, {
          draft: content,
          published: content,
          previous: row.published,
          previousAt: row.publishedAt,
          publishedAt: now,
          state: "published",
        } satisfies Partial<DocumentRow>);
      }

      const [updated] = await tx
        .update(cmsSiteDocuments)
        .set(next)
        .where(eq(cmsSiteDocuments.key, documentKey))
        .returning({ revision: cmsSiteDocuments.revision });
      await tx.insert(cmsSiteContentAudit).values({
        actorId,
        documentKey,
        action,
        revision: updated.revision,
      });
      return updated.revision;
    };

    if (key === "season-media") {
      const current = parseSiteData("media", mediaRow.published);
      const draft = parseSiteData("media", action === "save" ? relatedMedia.input : mediaRow.draft);
      const season = parseSiteData(key, action === "save" ? input : contentRow.draft);
      const publishedIds = new Set(current.items.map(({ id }) => id));
      const selected = seasonalMediaIds(season);
      const additions = draft.items.filter(({ id }) => selected.has(id) && !publishedIds.has(id));
      const available = parseSiteData("media", { items: [...current.items, ...additions] });
      checkSeasonMedia(season, available);

      if (action === "save") {
        const original = parseSiteData("media", mediaRow.draft);
        const known = new Set(original.items.map(({ id }) => id));
        const append = additions.filter(({ id }) => !known.has(id));
        if (append.length) await apply("media", mediaRow, { items: [...original.items, ...append] });
      } else if (additions.length) {
        // Publish only the new assets referenced by this seasonal revision.
        await checkPublication(tx, "media", available);
        const now = new Date();
        const state = JSON.stringify(draft) === JSON.stringify(available) ? "published" : mediaRow.state;
        await tx.update(cmsSiteDocuments).set({
          published: available,
          previous: mediaRow.published,
          previousAt: mediaRow.publishedAt,
          publishedAt: now,
          updatedAt: now,
          revision: mediaRow.revision + 1,
          state,
        }).where(eq(cmsSiteDocuments.key, "media"));
        await tx.insert(cmsSiteContentAudit).values({
          actorId, documentKey: "media", action: "publish", revision: mediaRow.revision + 1,
        });
        if (state === "published") await tx.delete(cmsSiteDocumentMediaDrafts);
      }
      return { revision: await apply(key, contentRow, input), mediaRevision: undefined };
    }

    const mediaRevision = await apply(
      "media",
      mediaRow,
      relatedMedia.input,
    );
    const nextRevision = action === "publish" && contentRow.state === "published"
      ? contentRow.revision
      : await apply(key, contentRow, input);
    if (action === "publish") {
      // Media is one document: this operation has just published all of its
      // draft assets, including changes linked from any other page.
      await tx.delete(cmsSiteDocumentMediaDrafts);
    } else {
      await tx
        .insert(cmsSiteDocumentMediaDrafts)
        .values({ documentKey: key, mediaRevision })
        .onConflictDoUpdate({
          target: cmsSiteDocumentMediaDrafts.documentKey,
          set: { mediaRevision, updatedAt: new Date() },
        });
    }
    return { revision: nextRevision, mediaRevision };
  });
}

async function linkedMediaChange(key: MediaOwner | "media") {
  if (key === "media") return undefined;
  const [links, media, document] = await Promise.all([
    db
      .select({ revision: cmsSiteDocumentMediaDrafts.mediaRevision })
      .from(cmsSiteDocumentMediaDrafts)
      .where(eq(cmsSiteDocumentMediaDrafts.documentKey, key)),
    readDocument("media"),
    readDocument(key),
  ]);
  // A standalone media publication may have consumed an older link. Ignore
  // it even on databases created before link cleanup was introduced.
  if (media.state === "published") return undefined;
  if (key === "season-media") {
    const publishedIds = new Set(media.published.items.map(({ id }) => id));
    const selected = seasonalMediaIds(document.draft as SeasonMedia);
    return [...selected].some((id) => !publishedIds.has(id)) ? { revision: media.revision } : undefined;
  }
  if (links[0]) return { revision: media.revision };

  // Backward-compatible recovery for media drafts saved before linkage was
  // persisted: infer the relation from changed media IDs used by the page.
  const published = new Map(
    media.published.items.map((item) => [item.id, JSON.stringify(item)]),
  );
  const changed = new Set(
    media.draft.items
      .filter((item) => published.get(item.id) !== JSON.stringify(item))
      .map((item) => item.id),
  );
  if (
    photoReferences(key, document.draft as SiteData[typeof key]).some((id) => changed.has(id))
  ) {
    return { revision: media.revision };
  }
  return undefined;
}

export function saveDraft(
  key: CmsDocumentKey,
  input: unknown,
  revision: number,
  actorId: string,
  relatedMedia?: RelatedMediaChange,
) {
  if (relatedMedia && key !== "media" && key !== "season" && key !== "guest-contact") {
    return changeRelated(
      key,
      revision,
      actorId,
      "save",
      input,
      relatedMedia,
    );
  }
  return change(key, revision, actorId, "save", input);
}

export async function submitDraft(
  key: SiteKey,
  revision: number,
  actorId: string,
  relatedMedia?: RelatedMediaChange,
) {
  const mediaChange = relatedMedia ?? await linkedMediaChange(key);
  if (mediaChange && key !== "media") {
    return changeRelated(
      key,
      revision,
      actorId,
      "submit",
      undefined,
      mediaChange,
    );
  }
  return change(key, revision, actorId, "submit");
}

export async function publishDraft(
  key: CmsDocumentKey,
  revision: number,
  actorId: string,
  relatedMedia?: RelatedMediaChange,
) {
  if (key === "season" || key === "guest-contact") return change(key, revision, actorId, "publish");
  const mediaChange = relatedMedia ?? await linkedMediaChange(key);
  if (mediaChange && key !== "media") {
    return changeRelated(
      key,
      revision,
      actorId,
      "publish",
      undefined,
      mediaChange,
    );
  }
  return change(key, revision, actorId, "publish");
}

export function restorePublished(
  key: CmsDocumentKey,
  revision: number,
  actorId: string,
) {
  return change(key, revision, actorId, "restore");
}
