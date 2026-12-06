"use server";

import { headers } from "next/headers";
import { registerParticipant as register } from "@/lib/server/register-participant";
import type { RegisterResult } from "@/lib/types";

export async function registerParticipant(slug: unknown, payload: unknown): Promise<RegisterResult> {
  return register(await headers(), slug, payload);
}
