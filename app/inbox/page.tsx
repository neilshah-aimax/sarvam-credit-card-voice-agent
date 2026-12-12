import { db } from "@/lib/store";
import { StaffNav, fmtDate, maskMobile } from "@/components/StaffNav";

export const dynamic = "force-dynamic";

export default async function Inbox() {
  const msgs = await db.listMessages();
  return (
    <div className="staff">
      <StaffNav active="inbox" />
      <main className="staff-main">
        <h1>Messaging gateway · SMS and email sent</h1>
        <p className="muted">Messages Riya sent after calls. SMS is simulated: real SMS in India needs a registered sender ID and approved templates on TRAI&apos;s DLT platform. Email is sent for real only if an email service key is configured.</p>
        <div className="phone-list">
          {msgs.length === 0 && <p className="muted">No messages yet.</p>}
          {msgs.map((m) => (
            <article key={m.id} className={`msg ${m.channel}`}>
              <header>
                <b>{m.channel === "sms" ? "SMS · AK-AAKASH" : "Email · Aakash Bank"}</b>
                <span>to {m.channel === "sms" ? maskMobile(m.to) : m.to} · {fmtDate(m.createdAt)} · {m.delivered}</span>
              </header>
              <p>{m.body}</p>
              {m.link && <a className="btn" href={m.link}>Open link</a>}
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}
