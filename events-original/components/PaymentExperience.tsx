import Link from "next/link";
import { CopyPhoneButton } from "./CopyPhoneButton";
import { PAYMENT_BANK_NAME } from "../lib/brand";
import { formatRub, paymentHeading } from "../lib/money";
import type { ImageAsset, PaymentDetails } from "../lib/types";

export function PaymentExperience({ details, logo, eventBase = "/event", mini = false }: {
  details: PaymentDetails;
  logo?: ImageAsset;
  eventBase?: string;
  mini?: boolean;
}) {
  const { event, fullName, total, eventPrice, paidActivities, payment } = details;
  // Первый шаг инструкции зависит от способа, выбранного в админпанели.
  const openBank = payment.url ? ` или нажмите кнопку «Открыть ${PAYMENT_BANK_NAME}»` : "";
  const firstStep =
    payment.qr && payment.phone
      ? `Переведите по номеру телефона в приложении ${PAYMENT_BANK_NAME} или отсканируйте QR-код ниже.`
      : payment.phone
        ? `Откройте приложение ${PAYMENT_BANK_NAME}${openBank} и выберите перевод по номеру телефона, указанному ниже.`
        : `Отсканируйте QR-код${openBank} — откроется ${PAYMENT_BANK_NAME}.`;
  const heading = paymentHeading(eventPrice, paidActivities.length > 0);
  const returnProps = mini ? { scroll: false, "data-mini-return": "" } : undefined;

  return (
    <main className="payment-page">
      <header className="payment-header">
        <Link className="back-link" href={`${eventBase}/${event.slug}`} {...returnProps}>
          <span aria-hidden="true">←</span> К мероприятию
        </Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo && <img className="payment-logo" src={logo.src} alt={logo.alt} />}
      </header>

      {total > 0 ? (
        <section className="payment-card" aria-labelledby="payment-title">
          <p className="payment-event">
            «{event.title}» · {event.dateLabel}
          </p>
          <h1 id="payment-title">{heading}</h1>

          <dl className="payment-facts">
            <div className="payment-amount">
              <dt>К оплате</dt>
              <dd data-testid="payment-amount">{formatRub(total)}</dd>
            </div>
            <div className="payment-payer">
              <dt>Плательщик</dt>
              <dd data-testid="payment-payer">{fullName}</dd>
            </div>
          </dl>

          {payment.qr || payment.phone ? (
            <ol className="payment-steps">
              <li>{firstStep}</li>
              <li>
                Введите сумму <strong>{formatRub(total)}</strong>.
              </li>
              <li>
                В сообщении к платежу укажите ФИО, как в анкете: <strong>{fullName}</strong>
              </li>
            </ol>
          ) : (
            <p className="payment-missing" role="status">
              Способ оплаты ещё не настроен. Свяжитесь с организаторами — они подскажут, как оплатить.
            </p>
          )}

          {payment.phone && (
            <div className="payment-phone" data-testid="payment-phone-block">
              <p className="payment-method-label">Перевод по номеру телефона</p>
              <p className="payment-phone-number" data-testid="payment-phone">
                {payment.phone}
              </p>
              {payment.recipient && <p className="payment-recipient">Получатель: {payment.recipient}</p>}
              <CopyPhoneButton phone={payment.phone} />
            </div>
          )}

          {payment.phone && payment.qr && (
            <p className="payment-or" aria-hidden="true">
              или
            </p>
          )}

          {payment.qr && (
            <figure className="payment-qr">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={payment.qr.src} alt={payment.qr.alt} width={280} height={280} />
              <figcaption>QR оплаты · {PAYMENT_BANK_NAME}</figcaption>
            </figure>
          )}
          {payment.url && (payment.qr || payment.phone) && (
            <a className="button-primary payment-open" href={payment.url} target="_blank" rel="noopener noreferrer">
              Открыть {PAYMENT_BANK_NAME}
            </a>
          )}

          <details className="payment-items">
            <summary>Из чего складывается сумма</summary>
            <ul>
              {eventPrice > 0 && (
                <li>
                  <span>Участие в мероприятии</span>
                  <span>{formatRub(eventPrice)}</span>
                </li>
              )}
              {paidActivities.map((activity, index) => (
                <li key={`${index}-${activity.title}`}>
                  <span>{activity.title}</span>
                  <span>{formatRub(activity.price)}</span>
                </li>
              ))}
            </ul>
          </details>

          <p className="payment-disclaimer">Оплата проходит в приложении банка. Сохраните эту страницу, чтобы вернуться к ней позже.</p>
        </section>
      ) : (
        <section className="payment-card payment-empty" aria-labelledby="payment-title">
          <p className="payment-event">
            «{event.title}» · {event.dateLabel}
          </p>
          <h1 id="payment-title">Оплата не требуется</h1>
          <p>
            В регистрации {fullName} нет услуг с фиксированной стоимостью. Если вы выбрали услуги с ценой по
            согласованию, администратор свяжется с вами.
          </p>
          <Link className="button-primary" href={`${eventBase}/${event.slug}`} {...returnProps}>
            К мероприятию
          </Link>
        </section>
      )}
    </main>
  );
}
