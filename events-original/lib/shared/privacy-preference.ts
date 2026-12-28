export const privacyPreferenceCookie = "rublevka_cookie_preference_v2";
export const privacyReturnHeader = "x-rublevka-privacy-return";
export const privacyChoicePath = "/privacy-choice";
export const privacySettingsId = "privacy-settings";
export const privacySettingsLinkId = "privacy-settings-link";
export const privacyNotice = "Мы используем необходимые cookie для работы сайта. С вашего разрешения можем использовать дополнительные cookie, чтобы улучшать наш сайт и делать его удобнее для гостей.";
export const analyticsRegistrationNotice = "При успешной регистрации на мероприятие сайт может передать в Яндекс Метрику факт регистрации без передачи персональных данных участника и идентификатора регистрации.";
export const analyticsPrivacyNotice = "Необходимые cookie помогают сайту работать и запоминать ваш выбор. С вашего согласия Яндекс Метрика использует аналитические cookie и хранилище браузера для подсчёта просмотров, кликов и переходов с рекламы. " + analyticsRegistrationNotice + " Например, _ym_uid различает браузеры, _ym_d хранит дату первого посещения, а _ym_isad помогает определить наличие блокировщика рекламы. При выборе «Только необходимые» аналитика не запускается. Чтобы отозвать согласие, снова откройте «Настройки конфиденциальности» и выберите «Только необходимые». Сайт остановит счётчик и удалит доступные ему аналитические cookie и данные из хранилища браузера.";
export const analyticsConsentText = "Нажимая «Разрешить аналитику», я соглашаюсь на использование ИП Ивлевым Михаилом Ивановичем аналитических cookie и передачу описанных в Политике технических сведений и данных о посещении ООО «ЯНДЕКС» для статистики сайта и оценки источников перехода. Выбор действует 30 дней или до моего отзыва. Я могу отозвать согласие в любое время, выбрав «Только необходимые» в настройках конфиденциальности. Этот выбор доступен независимо от пользования сайтом.";

export type PrivacyPreference = "accepted" | "accepted-analytics" | "declined";

export function isPrivacyPreference(value: unknown): value is PrivacyPreference {
  return value === "declined" || allowsOptionalCookies(value);
}

export function allowsOptionalCookies(value: unknown): value is "accepted" | "accepted-analytics" {
  return value === "accepted" || value === "accepted-analytics";
}
