export const privacyPreferenceCookie = "rublevka_cookie_preference_v2";
export const privacyReturnHeader = "x-rublevka-privacy-return";
export const privacyChoicePath = "/privacy-choice";
export const privacySettingsId = "privacy-settings";
export const privacySettingsLinkId = "privacy-settings-link";
export const privacyNotice = "Мы используем необходимые cookie для работы сайта. С вашего разрешения можем использовать дополнительные cookie, чтобы улучшать наш сайт и делать его удобнее для гостей.";

export function isPrivacyPreference(value: unknown): value is "accepted" | "declined" {
  return value === "accepted" || value === "declined";
}
