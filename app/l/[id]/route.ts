import { NextRequest, NextResponse } from "next/server";
import { addJourney, db } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Tracked short link: records that the customer opened a link we sent, then forwards them to it.
// Only the open is recorded (time and channel), nothing about the device.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const msg = await db.getMessage(params.id);
  if (!msg?.link) return NextResponse.redirect(new URL("/", req.url));
  // Link-preview bots (WhatsApp, Slack, email scanners) fetch links too: don't count them as opens.
  const ua = req.headers.get("user-agent") ?? "";
  const bot = /bot|preview|crawler|spider|facebookexternalhit|whatsapp|slack|discord|telegram/i.test(ua);
  if (!bot) {
    const now = new Date().toISOString();
    msg.clicks = (msg.clicks ?? 0) + 1;
    msg.firstClickAt = msg.firstClickAt ?? now;
    msg.lastClickAt = now;
    await db.saveMessage(msg);
    const how = msg.channel === "chat" ? "from the chat" : `from ${msg.channel.toUpperCase()}`;
    if (msg.ref?.type === "app") {
      const app = await db.getApplication(msg.ref.id);
      if (app && addJourney(app, "link_opened", how)) await db.saveApplication(app);
    } else if (msg.ref?.type === "pay") {
      const pay = await db.getPayment(msg.ref.id);
      if (pay && addJourney(pay, "link_opened", how)) await db.savePayment(pay);
    }
  }
  return NextResponse.redirect(msg.link, 302);
}
