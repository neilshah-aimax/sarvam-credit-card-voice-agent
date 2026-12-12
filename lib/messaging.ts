// Sends follow-up messages (application links, payment links, callback confirmations, reminders).
//
// SMS: always SIMULATED and shown in the Messaging gateway. Real SMS in India needs a registered
// sender ID and approved templates on the TRAI DLT platform, which a demo can't have.
// Email: sent for real only if RESEND_API_KEY is set (free tier at resend.com); otherwise simulated.
// Chat: shown straight in the customer's conversation with Riya.
//
// Every link is replaced with a short tracked link (/l/<message id>) so we can see whether it was
// opened, and every message carries an opt-out link (/stop/<message id>).

import { db, newId, type Message } from "./store.ts";

type Outgoing = Omit<Message, "id" | "createdAt" | "delivered" | "trackedLink" | "clicks" | "firstClickAt" | "lastClickAt"> & {
  /** Base URL of the site, for the opt-out link when the message has no link of its own */
  baseUrl?: string;
};

export async function sendMessage(m: Outgoing): Promise<Message> {
  const id = newId("MSG");
  const origin = m.link ? new URL(m.link).origin : m.baseUrl;
  const trackedLink = m.link && origin ? `${origin}/l/${id}` : undefined;
  const stop = origin ? `${origin}/stop/${id}` : "";
  const body = m.body
    .split("{link}").join(trackedLink ?? m.link ?? "")
    .split("{stop}").join(stop)
    // older call sites put the raw link in the text: track it too
    .split(m.link ?? "\u0000").join(trackedLink ?? m.link ?? "");
  const { baseUrl: _omit, ...rest } = m;
  const msg: Message = {
    ...rest,
    body: m.channel === "chat" ? body.replace(/\s*(Stop reminders|Reminders बंद करें|Reminders बंद करा|Reminders બંધ કરો): \S+/, "") : body,
    id,
    trackedLink,
    clicks: 0,
    createdAt: new Date().toISOString(),
    delivered: m.channel === "chat" ? "sent" : "simulated",
  };
  const key = process.env.RESEND_API_KEY;
  if (m.channel === "email" && key && /@/.test(m.to)) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.RESEND_FROM ?? "Aakash Bank (demo) <onboarding@resend.dev>",
          to: [m.to],
          subject: subjectFor(m.kind),
          text: msg.body,
        }),
      });
      msg.delivered = res.ok ? "sent" : "failed";
    } catch {
      msg.delivered = "failed";
    }
  }
  await db.saveMessage(msg);
  return msg;
}

function subjectFor(kind: Message["kind"]) {
  return {
    application: "Your Aakash Bank credit card application (demo)",
    payment: "Your Aakash Bank payment link (demo)",
    info: "Aakash Bank credit card details (demo)",
    callback: "Your Aakash Bank callback (demo)",
    reminder: "A reminder from Aakash Bank (demo)",
  }[kind];
}
