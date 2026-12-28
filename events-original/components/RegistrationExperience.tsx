"use client";

import Link from "next/link";
import { FormEvent, InputHTMLAttributes, useEffect, useMemo, useState, useTransition } from "react";
import { activityPriceText } from "../lib/activity-price";
import { formatRub, paymentSubject } from "../lib/money";
import type { ActivityView, EventView, RegisterResult, RegistrationReceipt } from "../lib/types";
import { ActivityCard } from "./ActivityCard";
import { ActivityDetails } from "./ActivityDetails";
import { EventDetailsScroll } from "./EventDetailsScroll";
import { EventMedia } from "./EventMedia";
import { reportMetrikaGoal } from "./Metrika";

type Props = {
  event: EventView;
  activities: ActivityView[];
  listHref?: string;
  paymentBase?: string;
  ticketBase?: string;
  registrationOpen?: boolean;
  registerAction: (slug: string, payload: unknown) => Promise<RegisterResult>;
  mini?: boolean;
  initialReceipt?: RegistrationReceipt;
  onReceiptChange?: (receipt: RegistrationReceipt | null) => void;
  /** Мероприятие прошло: вместо анкеты — «Регистрация закрыта». */
  closed?: boolean;
};

type ParticipantField = "fullName" | "phone" | "messenger" | "referralSource";
type Participant = Record<ParticipantField, string>;
type Errors = Partial<Record<ParticipantField, string>>;

const fieldOrder: ParticipantField[] = ["fullName", "phone", "messenger", "referralSource"];
const requiredFields: ParticipantField[] = ["fullName", "phone", "referralSource"];
const emptyParticipant: Participant = { fullName: "", phone: "", messenger: "", referralSource: "" };

// Быстрая проверка в браузере для подсказок; окончательную проверку выполняет сервер.
function validateField(field: ParticipantField, value: string): string | undefined {
  const trimmed = value.trim();
  if (field === "fullName" && trimmed.length < 2) return "Укажите фамилию, имя и отчество.";
  if (field === "phone" && trimmed.replace(/\D/g, "").length < 10) return "Укажите телефон полностью, например +7 900 000-00-00.";
  if (field === "referralSource") {
    if (!trimmed) return "Расскажите, откуда вы узнали о нас.";
    if (trimmed.length > 200) return "Ответ должен быть не длиннее 200 символов.";
  }
  return undefined;
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
};

function Field({ id, label, hint, error, ...inputProps }: FieldProps) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`field${error ? " has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...inputProps} className="ym-disable-keys" />
      {hint && <p className="field-hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

export function RegistrationExperience({
  event, activities, closed = false, listHref = "/", paymentBase = "/payment", ticketBase = "/ticket",
  registrationOpen = true, registerAction, mini = false, initialReceipt, onReceiptChange,
}: Props) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [activeDetails, setActiveDetails] = useState<ActivityView | null>(null);
  const [participant, setParticipant] = useState<Participant>(emptyParticipant);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<RegistrationReceipt | null>(initialReceipt ?? null);
  const [pending, startTransition] = useTransition();
  const returnProps = mini ? { scroll: false, "data-mini-return": "" } : undefined;

  useEffect(() => {
    if (initialReceipt) document.getElementById("success-state")?.focus();
  }, [initialReceipt]);

  const selectedActivities = useMemo(
    () => activities.filter((activity) => selectedIds.includes(activity.id)),
    [activities, selectedIds],
  );
  // Предварительный итог для участника; сохраняется сумма, пересчитанная сервером.
  // Участие — обязательная часть, услуги — по выбору.
  const eventPrice = event.priceKopecks ?? 0;
  const hasPaidActivities = selectedActivities.some((activity) => activity.pricingType === "fixed" && (activity.priceKopecks ?? 0) > 0);
  const total =
    eventPrice + selectedActivities.reduce((sum, activity) => sum + (activity.pricingType === "fixed" ? (activity.priceKopecks ?? 0) : 0), 0);
  const fullName = participant.fullName.trim();

  const toggleActivity = (id: number) => {
    if (receipt) return;
    setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const updateField = (field: ParticipantField, value: string) => {
    setParticipant((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const focusFirstInvalid = (next: Errors) => {
    const firstInvalid = fieldOrder.find((field) => next[field]);
    if (firstInvalid) document.getElementById(`field-${firstInvalid}`)?.focus();
    return !firstInvalid;
  };

  const handleSubmit = (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    if (!registrationOpen || pending || receipt) return;
    const next: Errors = {};
    for (const field of requiredFields) next[field] = validateField(field, participant[field]);
    setErrors(next);
    setFormError(null);
    if (!focusFirstInvalid(next)) return;

    const submittedPath = location.pathname;
    startTransition(async () => {
      try {
        const result = await registerAction(event.slug, { ...participant, activityIds: selectedIds });
        if (result.ok) {
          if (!mini) void reportMetrikaGoal("event_registration_success", submittedPath);
          setReceipt(result.receipt);
          onReceiptChange?.(result.receipt);
          window.requestAnimationFrame(() => document.getElementById("success-state")?.focus());
          return;
        }
        const serverErrors: Errors = {};
        for (const field of fieldOrder) serverErrors[field] = result.fieldErrors?.[field];
        setErrors(serverErrors);
        setFormError(result.message ?? "Не удалось сохранить регистрацию. Попробуйте ещё раз.");
        focusFirstInvalid(serverErrors);
      } catch {
        setFormError("Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.");
      }
    });
  };

  const startNewRegistration = () => {
    setReceipt(null);
    onReceiptChange?.(null);
    setParticipant(emptyParticipant);
    setSelectedIds([]);
    setErrors({});
    setFormError(null);
    window.requestAnimationFrame(() => document.getElementById("field-fullName")?.focus());
  };

  const hasPhoto = Boolean(event.heroImage || event.heroGallery?.length);
  const HeadingGroup = mini ? "h1" : "div";
  const Heading = mini ? "span" : "h1";
  return (
    <div className="registration-page ym-hide-content ym-disable-clickmap ym-disable-tracklink">
      <header
        className={`hero${hasPhoto ? "" : " no-photo"}${hasPhoto && event.heroFit === "contain" ? " has-poster" : ""}`}
        aria-labelledby="event-title"
      >
        <div className="hero-copy">
          <Link className="back-link hero-back" href={listHref} {...returnProps}>
            <span aria-hidden="true">←</span> Назад к списку мероприятий
          </Link>
          <HeadingGroup id={mini ? "event-title" : undefined} className={mini ? undefined : "event-heading-group"}>
            <span className="hero-kicker">{closed || !registrationOpen ? "Регистрация закрыта" : "Регистрация участников"}</span>
            <Heading className="hero-title" id={mini ? undefined : "event-title"}>«{event.title}»</Heading>
          </HeadingGroup>
          <dl className="event-facts">
            {event.scheduleFacts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
          {event.description && !closed && <p className="hero-lead">{event.description}</p>}
          {((!mini && !closed && registrationOpen) || event.longDescription) && (
            <div className="hero-actions">
              {!mini && !closed && registrationOpen && (
                <a className="button-primary" href="#registration">К анкете <span aria-hidden="true">↓</span></a>
              )}
              {event.longDescription && <EventDetailsScroll title={event.title} text={event.longDescription} mini={mini} />}
            </div>
          )}
        </div>
        {hasPhoto && <EventMedia cover={event.heroImage} gallery={event.heroGallery} fit={event.heroFit} title={event.title}
          detail={{
            dateBadge: mini ? { day: event.day, month: event.month } : undefined,
            caption: event.locationLabel, closed: closed || !registrationOpen,
          }} />}
      </header>

      {closed ? (
        <section className="section-shell closed-section" aria-labelledby="closed-title">
          <div className="closed-panel" data-testid="registration-closed">
            <h2 id="closed-title">Мероприятие уже прошло</h2>
            <p>
              «{event.title}» состоялось <span className="nowrap">{event.dateLabel}</span>. Посмотрите ближайшие мероприятия — возможно, вам
              подойдёт другое.
            </p>
            <Link className="button-primary" href={listHref} {...returnProps}>
              Ближайшие мероприятия
            </Link>
          </div>
        </section>
      ) : (
        <>
          <form className="ym-disable-submit" noValidate onSubmit={handleSubmit} aria-label="Анкета регистрации участника">
            <fieldset className="form-fieldset" disabled={!!receipt} hidden={mini && !!receipt}>
              <section className="form-step guest-step section-shell" id="registration" aria-labelledby="guest-title" tabIndex={mini ? undefined : -1}>
                <div className="guest-intro">
                  <div className="step-head">
                    <span className="step-number" aria-hidden="true">1</span>
                    <div>
                      <h2 id="guest-title">{registrationOpen ? "Данные участника" : "Регистрация"}</h2>
                      {registrationOpen && <p>Укажите ФИО, телефон и откуда узнали о нас. Мы свяжемся с вами для подтверждения регистрации.</p>}
                    </div>
                  </div>
                  {/* Заголовок постоянный, текст задаёт администратор у мероприятия. */}
                  {event.extraInfo && (
                    <aside className="extra-info" aria-labelledby="extra-info-title" data-testid="extra-info">
                      <h3 id="extra-info-title">Дополнительно</h3>
                      <p>{event.extraInfo}</p>
                    </aside>
                  )}
                </div>
                {registrationOpen ? <div className="guest-fields">
                  <Field
                    id="field-fullName"
                    label="ФИО"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    placeholder="Иванов Иван Иванович"
                    maxLength={150}
                    value={participant.fullName}
                    onChange={(e) => updateField("fullName", e.target.value)}
                    error={errors.fullName}
                    required
                  />
                  <Field
                    id="field-phone"
                    label="Телефон"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    placeholder="+7 900 000-00-00"
                    maxLength={32}
                    value={participant.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    error={errors.phone}
                    required
                  />
                  <Field
                    id="field-messenger"
                    label="Мессенджер для связи (необязательно)"
                    name="messenger"
                    type="text"
                    autoComplete="off"
                    placeholder="Telegram: @username"
                    maxLength={120}
                    hint="Укажите мессенджер и имя пользователя или номер телефона."
                    value={participant.messenger}
                    onChange={(e) => updateField("messenger", e.target.value)}
                    error={errors.messenger}
                  />
                  <Field
                    id="field-referralSource"
                    label="Откуда узнали о нас"
                    name="referralSource"
                    type="text"
                    maxLength={200}
                    value={participant.referralSource}
                    onChange={(e) => updateField("referralSource", e.target.value)}
                    error={errors.referralSource}
                    required
                  />
                </div> : <p className="registration-unavailable" role="status">Приём заявок пока закрыт.</p>}
              </section>

              {activities.length > 0 && (
                <section className="form-step activities-step section-shell" aria-labelledby="activities-title">
                  <div className="step-head step-head-row">
                    <span className="step-number" aria-hidden="true">2</span>
                    <div>
                      <h2 id="activities-title">
                        Дополнительные активности <span className="optional-badge">по желанию</span>
                      </h2>
                      <p>Выберите, что хотите добавить к участию.</p>
                    </div>
                  </div>
                  <div className="activities-grid" data-count={Math.min(activities.length, 4)}>
                    {activities.map((activity) => (
                      <ActivityCard
                        key={activity.id}
                        activity={activity}
                        selected={selectedIds.includes(activity.id)}
                        onToggle={toggleActivity}
                        onDetails={setActiveDetails}
                      />
                    ))}
                  </div>
                </section>
              )}
            </fieldset>

            {activities.length > 0 && (
              <aside className="day-section section-shell" aria-labelledby="day-title">
                <h2 id="day-title" className="day-title">Ваш день на Рублёвке</h2>
                <ol className="day-line">
                  <li className="day-stop main-stop">
                    <span className="day-dot" aria-hidden="true" />
                    <span className="day-time">{event.timeLabel}</span>
                    <strong>{event.title}</strong>
                    <span>Основная программа</span>
                  </li>
                  {selectedActivities.map((activity) => (
                    <li className="day-stop" key={activity.id}>
                      <span className="day-dot" aria-hidden="true" />
                      <span className="day-time">{activity.time ?? "По согласованию"}</span>
                      <strong>{activity.title}</strong>
                      <span>{activityPriceText(activity)}</span>
                    </li>
                  ))}
                </ol>
                {selectedActivities.length === 0 && (
                  <p className="day-empty">Добавьте активность — и здесь сложится продолжение вашего дня.</p>
                )}
              </aside>
            )}

            <section className="summary-section section-shell" aria-labelledby="summary-title">
              <div className="summary-main">
                {!receipt ? (
                  <>
                    <div className="step-head">
                      <span className="step-number" aria-hidden="true">{activities.length > 0 ? 3 : 2}</span>
                      <div>
                        <h2 id="summary-title">{registrationOpen ? "Завершите регистрацию" : "Стоимость участия и услуг"}</h2>
                        {registrationOpen && <p>Проверьте данные перед отправкой.</p>}
                      </div>
                    </div>
                    <dl className="summary-list">
                      {registrationOpen && <div>
                        <dt>Участник</dt>
                        <dd className={fullName ? undefined : "is-empty"}>{fullName || "ФИО пока не указано"}</dd>
                      </div>}
                      {eventPrice > 0 && (
                        <div>
                          <dt>Участие</dt>
                          <dd data-testid="summary-event-price">{formatRub(eventPrice)}</dd>
                        </div>
                      )}
                      <div>
                        <dt>Активности</dt>
                        <dd>
                          {selectedActivities.length
                            ? selectedActivities.map((item) => item.title).join(", ")
                            : "Без дополнительных активностей"}
                        </dd>
                      </div>
                      <div>
                        <dt>Итоговая стоимость</dt>
                        <dd className="summary-total" data-testid="summary-total">{formatRub(total)}</dd>
                      </div>
                    </dl>
                    {selectedActivities.some((item) => item.pricingType === "contact") && (
                      <p className="summary-note">Услуги без фиксированной цены в итог не входят — их стоимость уточнит администратор.</p>
                    )}
                    {registrationOpen && total > 0 && (
                      <p className="summary-note">
                        Оплатить {paymentSubject(eventPrice, hasPaidActivities)} можно будет сразу после регистрации.
                      </p>
                    )}
                    <div className="register-action">
                      {registrationOpen && <button className="button-primary submit-button" type="submit" disabled={pending} aria-busy={pending || undefined}>
                        {pending ? "Сохраняем регистрацию…" : "Зарегистрироваться"}
                      </button>}
                      {formError && (
                        <p className="field-error" role="alert">
                          {formError}
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="success-state" id="success-state" tabIndex={-1} aria-live="polite">
                    <p className="eyebrow">Готово</p>
                    <h2 id="summary-title">Регистрация завершена</h2>
                    <p className="success-event">
                      Вы зарегистрированы на: <strong>«{receipt.eventTitle}»</strong>
                    </p>
                    <dl className="summary-list">
                      <div>
                        <dt>Участник</dt>
                        <dd>{receipt.fullName}</dd>
                      </div>
                      <div>
                        <dt>Контакты</dt>
                        <dd data-testid="receipt-contacts">
                          {receipt.phone}
                          {receipt.messenger ? ` · ${receipt.messenger}` : ""}
                        </dd>
                      </div>
                      {receipt.eventPriceKopecks > 0 && (
                        <div>
                          <dt>Участие</dt>
                          <dd data-testid="receipt-event-price">{formatRub(receipt.eventPriceKopecks)}</dd>
                        </div>
                      )}
                      <div>
                        <dt>Активности</dt>
                        <dd>
                          {receipt.activities.length
                            ? receipt.activities.map((item) => `${item.title} — ${item.priceText}`).join(", ")
                            : "Без дополнительных активностей"}
                        </dd>
                      </div>
                      <div>
                        <dt>Фиксированная стоимость</dt>
                        <dd className="summary-total" data-testid="receipt-total">{formatRub(receipt.totalKopecks)}</dd>
                      </div>
                    </dl>
                    <div className="success-actions">
                      <Link className="button-primary" href={`${ticketBase}/${receipt.ticketKey}`} prefetch={false} scroll={mini ? false : undefined}>
                        Открыть билет
                      </Link>
                      {receipt.totalKopecks > 0 && (
                        <Link className="button-secondary" href={`${paymentBase}/${receipt.publicId}`} prefetch={false} scroll={mini ? false : undefined}>
                          Оплатить {paymentSubject(receipt.eventPriceKopecks, receipt.hasPaidActivities)}
                        </Link>
                      )}
                      <button className="button-secondary" type="button" onClick={startNewRegistration}>
                        Зарегистрировать ещё одного участника
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </form>

          <ActivityDetails
            activity={activeDetails}
            selected={activeDetails ? selectedIds.includes(activeDetails.id) : false}
            locked={!!receipt}
            onClose={() => setActiveDetails(null)}
            onToggle={toggleActivity}
          />
        </>
      )}
    </div>
  );
}
