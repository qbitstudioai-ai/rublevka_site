export const privacyPreferenceCookie = "rublevka_cookie_preference_v2";

export function isPrivacyPreference(value: unknown): value is "accepted" | "declined" {
  return value === "accepted" || value === "declined";
}
