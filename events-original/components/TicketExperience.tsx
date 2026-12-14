/* eslint-disable @next/next/no-img-element -- Ticket assets use local, print-ready originals. */
import Link from "next/link";
import type { ReactNode } from "react";
import { BRAND_LOGO } from "../lib/brand";
import { ticketAdmission, ticketBot, ticketBotText, ticketOrnament, ticketPaymentInstruction, ticketStatusText, ticketTitle, type TicketDetails } from "../lib/ticket";
import "./ticket.css";

export function TicketExperience({ ticket, pdf, paymentBase, actions }: {
  ticket: TicketDetails;
  pdf: string;
  paymentBase: string;
  actions?: ReactNode;
}) {
  const paymentInstruction = ticketPaymentInstruction(ticket);
  return (
    <main className="ticket" aria-labelledby="ticket-title">
      <div className="ticket-sheet">
        <header className="ticket-header">
          <img className="ticket-logo" src={BRAND_LOGO.src} alt={BRAND_LOGO.alt} />
          <p className="ticket-kicker">{ticketTitle}</p>
          <h1 className="ticket-title" id="ticket-title">{ticket.eventTitle}</h1>
          {ticket.schedule.map((line) => <p className="ticket-schedule" key={line}>{line}</p>)}
        </header>
        <div className="ticket-divider" aria-hidden="true"><img src={ticketOrnament} alt="" /></div>
        <dl className="ticket-facts">
          {ticket.facts.map(({ label, value }) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        <ul className="ticket-prices">
          {ticket.prices.map(({ title, price }, index) => (
            <li key={index}><span>{title}</span><span>{price}</span></li>
          ))}
        </ul>
        <div className="ticket-total"><span>Итого к оплате</span><strong>{ticket.total}</strong></div>
        <p className="ticket-status">{ticketStatusText[ticket.status]}</p>
        <footer className="ticket-footer">
          {ticket.qr && <img className="ticket-qr" src={ticket.qr.src} alt={ticket.qr.alt} />}
          <div className="ticket-instructions">
            {paymentInstruction && <p><strong>{paymentInstruction}</strong></p>}
            <p>{ticketAdmission}</p>
            <p>{ticketBotText.before}<a href={ticketBot} target="_blank" rel="noopener noreferrer">{ticketBotText.link}</a>{ticketBotText.after}</p>
          </div>
        </footer>
        <div className="ticket-actions">
          <a className="ticket-action ticket-action-primary" href={pdf} download>Скачать билет PDF</a>
          {ticket.status === "unconfirmed" && (
            <Link className="ticket-action" href={`${paymentBase}/${ticket.paymentId}`} prefetch={false}>Перейти к оплате</Link>
          )}
          {actions}
        </div>
      </div>
    </main>
  );
}
