// Sends follow-up messages (application links, payment links, callback confirmations).
//
// SMS: always SIMULATED and shown in the demo inbox. Real promotional or
// transactional SMS in India needs a registered sender ID and approved
// templates on the TRAI DLT platform, which a demo can't have.
// Email: sent for real only if RESEND_API_KEY is set (free tier at resend.com);
// otherwise simulated.

import { db, newId, type Message } from "./store.ts";

export async function sendMessage(m: Omit<Message, "id" | "createdAt" | "delivered">): Promise<Message> {
  // "chat" messages are shown straight in the customer's conversation, so they count as delivered.
  const msg: Message = { ...m, id: newId("MSG"), createdAt: new Date().toISOString(), delivered: m.channel === "chat" ? "sent" : "simulated" };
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
          text: m.body,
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
    callback: "Your Aakash Bank callback is booked (demo)",
  }[kind];
}
