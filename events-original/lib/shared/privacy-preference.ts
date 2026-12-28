export const privacyPreferenceCookie = "rublevka_cookie_preference_v2";
export const privacyReturnHeader = "x-rublevka-privacy-return";
export const privacyChoicePath = "/privacy-choice";
export const privacySettingsId = "privacy-settings";
export const privacySettingsLinkId = "privacy-settings-link";
export const privacyNotice = "Мы используем необходимые cookie для работы сайта. С вашего разрешения можем использовать дополнительные cookie, чтобы улучшать наш сайт и делать его удобнее для гостей.";
export const analyticsPrivacyNotice = "Необходимые cookie помогают сайту работать. Если вы разрешите аналитику, Яндекс Метрика будет использовать cookie для подсчёта просмотров, кликов и переходов. Вы можете изменить выбор в настройках конфиденциальности.";

export type PrivacyPreference = "accepted" | "accepted-analytics" | "declined";

export function isPrivacyPreference(value: unknown): value is PrivacyPreference {
  return value === "declined" || allowsOptionalCookies(value);
}

export function allowsOptionalCookies(value: unknown): value is "accepted" | "accepted-analytics" {
  return value === "accepted" || value === "accepted-analytics";
}
