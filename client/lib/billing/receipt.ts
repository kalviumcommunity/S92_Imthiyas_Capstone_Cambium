import type { InvoiceItem } from "@/lib/store/useSubscriptionStore";

const RECEIPT_STYLES = `
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #FAF7F0; color: #202920; padding: 48px; margin: 0; }
  .card { max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E4DCCB; border-radius: 16px; padding: 36px; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #E4DCCB; padding-bottom: 20px; margin-bottom: 20px; }
  .brand { font-size: 20px; font-weight: 600; color: #3E6248; font-family: Georgia, serif; }
  .meta { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #62685E; margin: 4px 0; }
  .spacer { height: 20px; }
  .row { display: flex; justify-content: space-between; gap: 16px; margin: 12px 0; font-size: 14px; }
  .total { border-top: 1px solid #E4DCCB; padding-top: 16px; margin-top: 24px; font-size: 18px; font-weight: 600; }
  .status { display: inline-block; background: #DCE6D7; color: #2F523B; padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 600; }
`;

/**
 * Safely populates a receipt Document using strictly DOM node creation and textContent.
 * Zero HTML string interpolation, zero document.write(), and zero inline scripts.
 */
export function populateReceiptDocument(doc: Document, inv: InvoiceItem): void {
  const safeText = (value: unknown, fallback = "—") => {
    const str = value == null ? fallback : String(value);
    const sanitized = str.replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "");
    return sanitized.trim() || fallback;
  };

  doc.title = `Receipt — ${safeText(inv.invoiceNumber, "invoice")}`;

  const head = doc.head || doc.getElementsByTagName("head")[0];
  if (head) {
    while (head.firstChild) head.removeChild(head.firstChild);
    const titleEl = doc.createElement("title");
    titleEl.textContent = `Receipt — ${safeText(inv.invoiceNumber, "invoice")}`;
    head.appendChild(titleEl);

    const styleEl = doc.createElement("style");
    styleEl.textContent = RECEIPT_STYLES;
    head.appendChild(styleEl);
  }

  const body = doc.body;
  while (body.firstChild) body.removeChild(body.firstChild);

  const card = doc.createElement("div");
  card.className = "card";

  const header = doc.createElement("div");
  header.className = "header";

  const brand = doc.createElement("div");
  brand.className = "brand";
  brand.textContent = "Cambium Research";

  const status = doc.createElement("div");
  status.className = "status";
  status.textContent = safeText(inv.status, "Preview");

  header.appendChild(brand);
  header.appendChild(status);
  card.appendChild(header);

  const invMeta = doc.createElement("div");
  invMeta.className = "meta";
  invMeta.textContent = `Invoice: ${safeText(inv.invoiceNumber)}`;
  card.appendChild(invMeta);

  const dateMeta = doc.createElement("div");
  dateMeta.className = "meta";
  dateMeta.textContent = `Date: ${safeText(inv.date)}`;
  card.appendChild(dateMeta);

  const spacer = doc.createElement("div");
  spacer.className = "spacer";
  card.appendChild(spacer);

  const appendRow = (label: string, value: string, boldValue = false, extraClass = "") => {
    const row = doc.createElement("div");
    row.className = extraClass ? `row ${extraClass}` : "row";

    const labelEl = doc.createElement("span");
    labelEl.textContent = label;

    const valueEl = doc.createElement(boldValue ? "strong" : "span");
    valueEl.textContent = value;

    row.appendChild(labelEl);
    row.appendChild(valueEl);
    card.appendChild(row);
  };

  appendRow("Plan", safeText(inv.plan), true);
  appendRow("Payment method", safeText(inv.method), false);
  appendRow("Total", safeText(inv.amount, "$0.00"), false, "total");

  body.appendChild(card);
}

/**
 * Opens the browser print dialog using an isolated, script-free hidden iframe.
 * Avoids document.write(), inline scripts, popup blockers, and window.opener exposure.
 */
export function openPrintableReceipt(inv: InvoiceItem): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.setAttribute("sandbox", "allow-modals allow-same-origin");
  iframe.style.position = "fixed";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";

  document.body.appendChild(iframe);

  const cleanup = () => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  try {
    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!frameDoc) {
      cleanup();
      return;
    }
    populateReceiptDocument(frameDoc, inv);
    iframe.contentWindow?.addEventListener?.("afterprint", cleanup, { once: true });
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
  } finally {
    setTimeout(cleanup, 60000);
  }
}
