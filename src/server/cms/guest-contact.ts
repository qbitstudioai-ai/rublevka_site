import { eq, sql } from "drizzle-orm";
import { db } from "../events/db";
import { guestContactSchema, type GuestContactSettings } from "./model";
import { cmsSiteContentAudit, cmsSiteDocuments } from "./schema";

const key = "guest-contact";

const defaults: GuestContactSettings = {
  webEnabled: true,
  telegramEnabled: true,
  maxEnabled: false,
  maxUrl: "",
};

export async function readGuestContactSettings() {
  if (!process.env.DATABASE_URL) return defaults;
  const [record] = await db.select({ published: cmsSiteDocuments.published })
    .from(cmsSiteDocuments).where(eq(cmsSiteDocuments.key, key));
  return record ? guestContactSchema.parse(record.published) : defaults;
}

export async function readPublicGuestContactSettings() {
  try {
    return await readGuestContactSettings();
  } catch {
    console.warn("Guest contact settings unavailable.");
    return { ...defaults, webEnabled: false, telegramEnabled: false };
  }
}

export async function saveGuestContactSettings(settings: GuestContactSettings, actorId: string) {
  const content = guestContactSchema.parse(settings);
  const now = new Date();
  const values = { draft: content, published: content, publishedAt: now, updatedAt: now };
  await db.transaction(async (tx) => {
    const [record] = await tx.insert(cmsSiteDocuments).values({ key, ...values })
      .onConflictDoUpdate({
        target: cmsSiteDocuments.key,
        set: { ...values, revision: sql`${cmsSiteDocuments.revision} + 1` },
      }).returning({ revision: cmsSiteDocuments.revision });
    await tx.insert(cmsSiteContentAudit).values({
      actorId, documentKey: key, action: "publish", revision: record.revision,
    });
  });
}
