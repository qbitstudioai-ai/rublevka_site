import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import sharp from "sharp";
import { BRAND_LOGO } from "../brand";
import { ticketAdmission, ticketBot, ticketBotText, ticketOrnament, ticketPaymentInstruction, ticketPrivateHeaders, ticketStatusText, ticketTitle, type TicketDetails } from "../ticket";
import { ticketPublicDir, ticketQrPng } from "./ticket-data";

const [pageWidth, pageHeight] = [148, 210].map((mm) => mm * 72 / 25.4);
const margin = 31;
const width = pageWidth - 2 * margin;
const bodySize = 10.5;
const colors = { paper: "#fffdf6", ink: "#2c190f", muted: "#6f5a43", rule: "#b08756", accent: "#714820", tint: "#f7eedc" };
const asset = (url: string) => path.join(ticketPublicDir, url.replace(/^\/meropriyatiya\//, ""));
const font = (name: string) => path.resolve("node_modules", "@expo-google-fonts", "montserrat", name);

let assets: Promise<Buffer[]> | undefined;
function printAssets() {
  assets ??= Promise.all([
    sharp(asset(BRAND_LOGO.src)).png().toBuffer(),
    sharp(asset(ticketOrnament)).png().toBuffer(),
    readFile(asset("/meropriyatiya/fonts/BalkaraFreeCond.ttf")),
    readFile(font("400Regular/Montserrat_400Regular.ttf")),
    readFile(font("700Bold/Montserrat_700Bold.ttf")),
  ]).catch((error: unknown) => { assets = undefined; throw error; });
  return assets;
}

async function makeTicketPdf(ticket: TicketDetails) {
  const [[logo, ornament, display, regular, bold], qr] = await Promise.all([printAssets(), ticketQrPng(ticket.qr?.src)]);
  const printableTicket = qr ? ticket : { ...ticket, qr: null };
  const doc = new PDFDocument({
    size: [pageWidth, pageHeight],
    margin,
    autoFirstPage: false,
    info: { Title: ticketTitle, Author: "Загородный комплекс «Рублёвка»" },
  });
  const result = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.once("error", reject);
    doc.once("end", () => resolve(Buffer.concat(chunks)));
  });

  doc.registerFont("Body", regular).registerFont("Bold", bold).registerFont("Display", display);
  doc.on("pageAdded", () => {
    doc.save();
    doc.rect(0, 0, pageWidth, pageHeight).fill(colors.paper);
    doc.lineWidth(.6).rect(12, 12, pageWidth - 24, pageHeight - 24).stroke(colors.rule);
    doc.lineWidth(.35).rect(16, 16, pageWidth - 32, pageHeight - 32).stroke(colors.rule);
    doc.restore();
    doc.x = margin;
    doc.y = margin;
  });
  doc.addPage();

  function ensureSpace(height: number) {
    if (doc.y + height > pageHeight - margin) doc.addPage();
  }

  doc.image(logo, (pageWidth - 67) / 2, margin, { fit: [67, 60], align: "center", valign: "center" });
  doc.y = margin + 64;
  doc.font("Bold").fontSize(9).fillColor(colors.accent).text(ticketTitle.toUpperCase(), { width, align: "center", characterSpacing: 1.1 });
  doc.moveDown(.28);
  doc.font("Display").fontSize(ticket.eventTitle.length > 95 ? 25 : 32).fillColor(colors.ink).text(ticket.eventTitle, { width, align: "center" });
  doc.font("Body").fontSize(bodySize).fillColor(colors.muted);
  for (const line of ticket.schedule) doc.text(line, { width, align: "center" });
  doc.moveDown(.45);
  ensureSpace(27);
  const divider = doc.y + 9;
  doc.moveTo(margin, divider).lineTo(pageWidth / 2 - 20, divider).stroke(colors.rule);
  doc.moveTo(pageWidth / 2 + 20, divider).lineTo(pageWidth - margin, divider).stroke(colors.rule);
  doc.image(ornament, pageWidth / 2 - 14, divider - 12, { fit: [28, 24], align: "center", valign: "center" });
  doc.y = divider + 13;

  function factRow(facts: TicketDetails["facts"]) {
    const gap = 12;
    const columnWidth = (width - gap * (facts.length - 1)) / facts.length;
    const options = { width: columnWidth };
    const heights = facts.map(({ label, value }) =>
      doc.font("Body").fontSize(8.5).heightOfString(label, options)
        + doc.font("Bold").fontSize(bodySize).heightOfString(value, options),
    );
    const rowHeight = Math.max(...heights) + 4;
    ensureSpace(rowHeight);
    const top = doc.y;
    facts.forEach(({ label, value }, i) => {
      doc.font("Body").fontSize(8.5).fillColor(colors.muted).text(label, margin + i * (columnWidth + gap), top, options);
      doc.font("Bold").fontSize(bodySize).fillColor(colors.ink).text(value, options);
    });
    doc.x = margin;
    doc.y = top + rowHeight;
  }
  factRow(ticket.facts.slice(0, 1));
  factRow(ticket.facts.slice(1, 3));
  factRow(ticket.facts.slice(3));

  doc.y += 4;
  for (const { title, price } of ticket.prices) {
    const priceWidth = 105;
    const titleWidth = width - priceWidth - 10;
    const priceHeight = doc.font("Bold").fontSize(bodySize).heightOfString(price, { width: priceWidth });
    const titleHeight = doc.font("Body").fontSize(bodySize).heightOfString(title, { width: titleWidth });
    const rowHeight = Math.max(priceHeight, titleHeight) + 10;
    ensureSpace(rowHeight);
    const top = doc.y;
    doc.moveTo(margin, top).lineTo(pageWidth - margin, top).stroke(colors.rule);
    doc.fillColor(colors.ink).text(title, margin, top + 5, { width: titleWidth });
    doc.font("Bold").text(price, pageWidth - margin - priceWidth, top + 5, { width: priceWidth, align: "right" });
    doc.x = margin;
    doc.y = top + rowHeight;
  }

  ensureSpace(65);
  const totalTop = doc.y;
  doc.rect(margin, totalTop, width, 28).fill(colors.tint);
  doc.font("Body").fontSize(bodySize).fillColor(colors.muted).text("Итого к оплате", margin + 8, totalTop + 8, { width: 125 });
  doc.font("Bold").fontSize(17).fillColor(colors.accent).text(ticket.total, margin + 134, totalTop + 4, { width: width - 142, align: "right" });
  doc.font("Body").fontSize(8.5).fillColor(colors.muted).text(ticketStatusText[ticket.status], margin, totalTop + 33, { width });
  doc.y += 10;

  const qrSize = 114;
  const textWidth = qr ? width - qrSize - 13 : width;
  const textX = pageWidth - margin - textWidth;
  const options = { width: textWidth };
  const paymentText = ticketPaymentInstruction(printableTicket);
  const botLine = ticketBotText.before + ticketBotText.link + ticketBotText.after;
  const paymentHeight = paymentText ? doc.font("Bold").fontSize(bodySize).heightOfString(paymentText, options) + 5 : 0;
  const instructionsHeight = doc.font("Body").fontSize(bodySize).heightOfString(ticketAdmission, options)
    + doc.heightOfString(botLine, options) + paymentHeight + 8;
  ensureSpace(Math.max(qr ? qrSize : 0, instructionsHeight));
  const footerTop = doc.y;
  if (qr) {
    doc.rect(margin, footerTop, qrSize, qrSize).fill("#fff");
    doc.image(qr, margin + 8, footerTop + 8, { fit: [qrSize - 16, qrSize - 16], align: "center", valign: "center" });
  }
  doc.x = textX;
  doc.fillColor(colors.ink);
  if (paymentText) {
    doc.font("Bold").text(paymentText, options);
    doc.y += 5;
  }
  doc.font("Body").text(ticketAdmission, options);
  doc.y += 5;
  doc.fillColor(colors.accent).text(botLine, { ...options, link: ticketBot, underline: true });
  doc.end();
  return result;
}

export async function ticketPdfResponse(ticket: TicketDetails | null, inline = false) {
  if (!ticket) return new Response(null, { status: 404, headers: ticketPrivateHeaders });
  const body = await makeTicketPdf(ticket);
  return new Response(new Uint8Array(body), {
    headers: {
      ...ticketPrivateHeaders,
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="rublevka-ticket.pdf"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
