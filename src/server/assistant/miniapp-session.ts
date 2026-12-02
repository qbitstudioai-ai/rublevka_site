import { randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "../events/db";
import { digest } from "./chat-store";
import { miniAppLaunchSeconds, miniAppSessionSeconds, type verifyMiniAppLaunch } from "./miniapp-auth";
import { assistantMiniAppSessions as sessions } from "./schema";
import { ApiError } from "./security";

type Launch = ReturnType<typeof verifyMiniAppLaunch>;
const tokenFormat = /^[\w-]{43}$/;

export async function miniAppIdentity(token: string | undefined, proof: string) {
  if (!token || !tokenFormat.test(token)) throw new ApiError(401, "session_required");
  const [session] = await db.select({ userId: sessions.telegramUserId }).from(sessions).where(and(
    eq(sessions.proof, proof), eq(sessions.tokenHash, digest(token)), gt(sessions.expiresAt, new Date()),
  ));
  if (!session) throw new ApiError(401, "session_required");
  return session.userId;
}

export async function openMiniAppSession(launch: Launch, previous: string | undefined, now: number) {
  const previousHash = previous && tokenFormat.test(previous) ? digest(previous) : null;
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(sessions).where(eq(sessions.proof, launch.proof));
    if (existing) {
      if (!previousHash || previousHash !== existing.tokenHash || existing.telegramUserId !== launch.userId ||
          existing.expiresAt.getTime() <= now * 1000) throw new ApiError(409, "launch_used");
      return null;
    }
    if (now - launch.issued >= miniAppLaunchSeconds) throw new ApiError(401, "launch_expired");
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date((Math.min(now, launch.issued) + miniAppSessionSeconds) * 1000);
    const [created] = await tx.insert(sessions).values({
      tokenHash: digest(token), telegramUserId: launch.userId, proof: launch.proof, expiresAt,
    }).onConflictDoNothing().returning();
    if (!created) throw new ApiError(409, "launch_used");
    if (previousHash) await tx.update(sessions).set({ tokenHash: null }).where(eq(sessions.tokenHash, previousHash));
    return { token, maxAge: Math.ceil(expiresAt.getTime() / 1000 - now) };
  });
}
