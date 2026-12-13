"use client";

import { useEffect, useState } from "react";
import type { Payment } from "@/lib/store";
import { Logo } from "@/components/Logo";

export default function Pay({ params }: { params: { id: string } }) {
  const [pay, setPay] = useState<Payment | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [method, setMethod] = useState<"upi" | "card" | "netbanking">("upi");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/pay/${params.id}`).then(async (r) => {
      const d = await r.json();
      if (!r.ok) return setError(d.error);
      setPay(d.payment);
      setName(d.name);
      void fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "pay", id: params.id, step: "page_viewed" }) });
    });
  }, [params.id]);

  const confirm = async () => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 1200));
    const r = await fetch(`/api/pay/${params.id}?method=${method}`, { method: "POST" });
    const d = await r.json();
    setBusy(false);
    if (!r.ok) return setError(d.error);
    setPay(d.payment);
  };

  return (
    <div className="site">
      <div className="demo-bar">Mock payment page · no real money moves · no card or bank details are collected</div>
      <main className="wrap" style={{ maxWidth: 520 }}>
        <Logo size={24} />
        {error && <div className="error">{error}</div>}
        {pay && (
          <div className="panel pay">
            <h1>Secure payment</h1>
            <p className="muted">{name ? `For ${name} · ` : ""}Reference {pay.id}</p>
            <div className="amount">₹{pay.amount.toLocaleString("en-IN")}</div>
            <p>{pay.purpose}</p>
            {pay.status === "paid" ? (
              <div className="panel lead">
                <h3>Payment successful (simulated)</h3>
                <p>Thank you. A receipt has been sent by SMS. Reference {pay.id}.</p>
                {pay.applicationId && (
                  <a className="btn primary big" href={`/apply/${pay.applicationId}`}>Next: finish your application →</a>
                )}
              </div>
            ) : (
              <>
                <div className="methods">
                  {(["upi", "card", "netbanking"] as const).map((m) => (
                    <button key={m} className={`lang ${method === m ? "on" : ""}`} onClick={() => {
                      setMethod(m);
                      void fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "pay", id: params.id, step: "method_selected", detail: m }) });
                    }}>
                      {m === "upi" ? "UPI" : m === "card" ? "Debit card" : "Net banking"}
                    </button>
                  ))}
                </div>
                <p className="muted small">
                  {method === "upi" && "In a real payment you would approve the request in your UPI app with your UPI PIN."}
                  {method === "card" && "In a real payment you would enter card details on the payment gateway and approve with an OTP from your bank."}
                  {method === "netbanking" && "In a real payment you would be redirected to your bank's net banking page."}
                  {" "}This demo skips that step and never asks for those details.
                </p>
                <button className="btn primary big" onClick={confirm} disabled={busy}>{busy ? "Processing…" : `Simulate paying ₹${pay.amount.toLocaleString("en-IN")}`}</button>
                <p className="muted small">Aakash Bank will never ask for your OTP, PIN or CVV on a call or message.</p>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
