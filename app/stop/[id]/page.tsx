"use client";

import { useState } from "react";
import { CONTACT } from "@/lib/greetings";
import { Logo } from "@/components/Logo";

export default function Stop({ params }: { params: { id: string } }) {
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const stop = async () => {
    const r = await fetch(`/api/stop/${params.id}`, { method: "POST" });
    if (r.ok) setDone(true);
    else setErr("Sorry, we couldn't find that message. Please call us to stop reminders.");
  };
  return (
    <main className="wrap" style={{ maxWidth: 520 }}>
      <Logo size={24} />
      <h1>Stop reminders</h1>
      {done ? (
        <p>Done. We won&apos;t send you any more reminders about this. You can still contact us any time on {CONTACT.phone}.</p>
      ) : (
        <>
          <p>We&apos;ll stop reminder messages and calls about your application or payment. Messages you ask for, such as a callback you book, will still reach you.</p>
          <button className="btn primary" onClick={stop}>Stop reminders</button>
          {err && <p className="error">{err}</p>}
        </>
      )}
    </main>
  );
}
