import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { formatINR } from "@/lib/utils/format";

interface SendEmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
  template: string;
}

function getEmailProvider(): "resend" | "none" {
  if (process.env.RESEND_API_KEY?.trim()) return "resend";
  return "none";
}

export function isEmailConfigured(): boolean {
  return getEmailProvider() !== "none";
}

async function logEmailNotification(
  payload: SendEmailPayload,
  provider: string,
  status: "SENT" | "SKIPPED" | "FAILED",
  error?: string,
) {
  if (!isDatabaseConfigured()) return;
  try {
    await prisma.emailNotification.create({
      data: {
        to: payload.to,
        subject: payload.subject,
        template: payload.template,
        provider,
        status,
        error: error ?? null,
      },
    });
  } catch {
    // Non-blocking audit log
  }
}

export async function sendTransactionalEmail(payload: SendEmailPayload): Promise<void> {
  const provider = getEmailProvider();
  const from = process.env.EMAIL_FROM?.trim() || "THE GOKU DRIP <orders@thegokudrip.com>";

  if (provider === "none") {
    await logEmailNotification(payload, "console", "SKIPPED", "RESEND_API_KEY not configured");
    return;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      await logEmailNotification(payload, "resend", "FAILED", `${res.status}: ${errText}`);
      return;
    }

    await logEmailNotification(payload, "resend", "SENT");
  } catch (err) {
    await logEmailNotification(
      payload,
      "resend",
      "FAILED",
      err instanceof Error ? err.message : "Email dispatch failed",
    );
  }
}

export async function sendOrderConfirmationEmail(order: {
  orderNumber: string;
  guestName: string;
  guestEmail: string;
  totalAmount: number;
  paymentMethod: string;
  items: { productName: string; size: string; quantity: number; totalPrice: number }[];
}): Promise<void> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.thegokudrip.com";
  const trackUrl = `${siteUrl.replace(/\/+$/, "")}/track-order?orderNumber=${encodeURIComponent(order.orderNumber)}`;

  const itemLines = order.items
    .map((it) => `${it.productName} (${it.size}) x ${it.quantity} - ${formatINR(it.totalPrice)}`)
    .join("\n");

  const itemRowsHtml = order.items
    .map(
      (it) =>
        `<li>${it.productName} (${it.size}) &times; ${it.quantity} — <strong>${formatINR(it.totalPrice)}</strong></li>`,
    )
    .join("");

  await sendTransactionalEmail({
    to: order.guestEmail,
    template: "order_confirmation",
    subject: `Order Confirmed: ${order.orderNumber} — THE GOKU DRIP`,
    text: `Hi ${order.guestName},\n\nYour order ${order.orderNumber} (${order.paymentMethod}) for ${formatINR(order.totalAmount)} is confirmed.\n\nItems:\n${itemLines}\n\nTrack your order: ${trackUrl}\n\n— THE GOKU DRIP`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:auto;color:#171B23;">
      <h2>Order Confirmed — ${order.orderNumber}</h2>
      <p>Hi ${order.guestName}, thank you for shopping with <strong>THE GOKU DRIP</strong>.</p>
      <p><strong>Payment Method:</strong> ${order.paymentMethod}<br/><strong>Total:</strong> ${formatINR(order.totalAmount)}</p>
      <ul>${itemRowsHtml}</ul>
      <p><a href="${trackUrl}">Track your order anytime</a></p>
    </div>`,
  });
}

export async function sendOrderShippedEmail(order: {
  orderNumber: string;
  guestName: string;
  guestEmail: string;
  courierName: string | null;
  trackingNumber: string | null;
}): Promise<void> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.thegokudrip.com";
  const trackUrl = `${siteUrl.replace(/\/+$/, "")}/track-order?orderNumber=${encodeURIComponent(order.orderNumber)}`;

  await sendTransactionalEmail({
    to: order.guestEmail,
    template: "order_shipped",
    subject: `Shipped: ${order.orderNumber} — THE GOKU DRIP`,
    text: `Hi ${order.guestName},\n\nYour order ${order.orderNumber} has shipped${order.courierName ? ` via ${order.courierName}` : ""}.\nTracking / AWB: ${order.trackingNumber || "Updating shortly"}\n\nTrack here: ${trackUrl}`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:auto;color:#171B23;">
      <h2>Your TGD Drop Is On The Way</h2>
      <p>Hi ${order.guestName}, order <strong>${order.orderNumber}</strong> has been dispatched.</p>
      <p><strong>Courier:</strong> ${order.courierName || "Assigned Courier"}<br/><strong>AWB / Tracking:</strong> ${order.trackingNumber || "Updating shortly"}</p>
      <p><a href="${trackUrl}">Track Shipment</a></p>
    </div>`,
  });
}

export async function sendRefundNotificationEmail(order: {
  orderNumber: string;
  guestName: string;
  guestEmail: string;
  refundAmount: number;
  reason: string;
}): Promise<void> {
  await sendTransactionalEmail({
    to: order.guestEmail,
    template: "refund_recorded",
    subject: `Refund Update for ${order.orderNumber} — THE GOKU DRIP`,
    text: `Hi ${order.guestName},\n\nA refund of ${formatINR(order.refundAmount)} has been initiated for order ${order.orderNumber} (${order.reason}).`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:auto;color:#171B23;">
      <h2>Refund Initiated — ${order.orderNumber}</h2>
      <p>Hi ${order.guestName}, a refund of <strong>${formatINR(order.refundAmount)}</strong> has been initiated for your order.</p>
      <p><strong>Reason:</strong> ${order.reason}</p>
    </div>`,
  });
}

export async function sendContactReplyEmail(ticket: {
  name: string;
  email: string;
  subject: string;
  replyText: string;
}): Promise<void> {
  await sendTransactionalEmail({
    to: ticket.email,
    template: "contact_reply",
    subject: `Re: ${ticket.subject} — THE GOKU DRIP Support`,
    text: `Hi ${ticket.name},\n\n${ticket.replyText}\n\n— THE GOKU DRIP Support`,
    html: `<div style="font-family:sans-serif;max-width:560px;margin:auto;color:#171B23;">
      <h3>Support Update</h3>
      <p>Hi ${ticket.name},</p>
      <p>${ticket.replyText}</p>
      <p>— THE GOKU DRIP Support</p>
    </div>`,
  });
}
