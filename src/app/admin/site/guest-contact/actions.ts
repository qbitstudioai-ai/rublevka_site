"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSiteMutation } from "@/server/cms/auth";
import { saveGuestContactSettings } from "@/server/cms/guest-contact";
import { guestContactSchema } from "@/server/cms/model";

const page = "/admin/site/guest-contact";

export async function updateGuestContact(form: FormData) {
  const user = await requireSiteMutation(true);
  const result = guestContactSchema.safeParse({
    webEnabled: form.get("webEnabled") === "on",
    telegramEnabled: form.get("telegramEnabled") === "on",
    maxEnabled: form.get("maxEnabled") === "on",
    maxUrl: form.get("maxUrl") ?? "",
  });
  if (!result.success) redirect(page + "?error=max");
  try {
    await saveGuestContactSettings(result.data, user.id);
  } catch {
    console.error("Could not save guest contact settings.");
    redirect(page + "?error=save");
  }
  revalidatePath("/(public)", "layout");
  redirect(page + "?saved=1");
}
