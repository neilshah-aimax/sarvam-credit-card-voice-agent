"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { CARDS, type Card } from "@/lib/knowledge";
import type { Application, Decision } from "@/lib/store";

type CustomerDecision = Pick<Decision, "outcome" | "reasons" | "limit" | "offerCard" | "decidedAt">;
type AppView = Omit<Application, "decision"> & { decision?: CustomerDecision };
const inr = (n?: number) => `₹${(n ?? 0).toLocaleString("en-IN")}`;
import { CONTACT } from "@/lib/greetings";
import { Logo } from "@/components/Logo";

const FIELDS: { key: string; label: string; placeholder?: string }[] = [
  { key: "name", label: "Full name (as per PAN)" },
  { key: "email", label: "Email" },
  { key: "city", label: "City" },
  { key: "address_line", label: "Address", placeholder: "Flat, building, street" },
  { key: "pincode", label: "PIN code" },
  { key: "employment", label: "Employment type", placeholder: "Salaried / Self-employed" },
  { key: "employer", label: "Employer or business name" },
  { key: "income_range", label: "Monthly income range" },
];

export default function Apply({ params }: { params: { id: string } }) {
  const [app, setApp] = useState<AppView | null>(null);
  const [bureauOk, setBureauOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [card, setCard] = useState<Card | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [consents, setConsents] = useState({ terms: false, mitc: false, bureau: false });
  const [kyc, setKyc] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const startedRef = useRef(false);

  useEffect(() => {
    fetch(`/api/apply/${params.id}`).then(async (r) => {
      const d = await r.json();
      if (!r.ok) return setError(d.error);
      setApp(d.application);
      setCard(d.card);
      setFields(d.application.fields);
      void fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "app", id: params.id, step: "page_viewed" }) });
      if (d.application.status === "submitted") setDone(true);
    });
  }, [params.id]);

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    setError(null);
    const r = await fetch(`/api/apply/${params.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
    const d = await r.json();
    setBusy(false);
    if (r.ok) setApp(d.application);
    else setError(d.error);
  };
  const verifyKyc = () => act("kyc", { bureauConsent: bureauOk });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!kyc) return setError("Please complete identity verification first.");
    const r = await fetch(`/api/apply/${params.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields, consents }) });
    const d = await r.json();
    if (!r.ok) return setError(d.error);
    setApp(d.application);
    setDone(true);
  };

  return (
    <div className="site">
      <div className="demo-bar">Demo application form · Aakash Bank is fictional · please don&apos;t enter real personal or financial details</div>
      <main className="wrap" style={{ maxWidth: 760 }}>
        <Logo size={24} />
        {error && !app && <div className="error">{error}</div>}
        {app && card && (
          <>
            <h1>{card.name} application</h1>
            <p className="muted">{done ? `Reference ${app.id}.` : `Pre-filled from your call with Riya. About 2 minutes to finish. Reference ${app.id}.`}</p>
            {!done && (
              <ol className="steps3">
                <li className="on">1. Check your details</li>
                <li className={kyc ? "on" : ""}>2. Verify identity</li>
                <li>3. Agree and submit</li>
              </ol>
            )}
            {done ? (
              <>
                <div className="panel lead">
                  <h3>Application submitted{app.submittedVia === "call" ? " on your call with Riya" : ""}</h3>
                  {app.submittedVia === "call" && (
                    <div className="kv small">
                      {Object.entries(app.fields).filter(([k, v]) => v && k !== "language").map(([k, v]) => (
                        <Fragment key={k}><span>{k.replace(/_/g, " ")}</span><b>{v}</b></Fragment>
                      ))}
                    </div>
                  )}
                  {!app.kycVerified && (
                    <>
                      <h3 style={{ marginTop: 16 }}>Last step: identity verification and credit check</h3>
                      <p className="muted small">Verify your PAN and Aadhaar securely through DigiLocker. Riya never asks for these on a call.</p>
                      {card.minCreditScore !== null && (
                        <label className="check"><input type="checkbox" checked={bureauOk} onChange={(e) => setBureauOk(e.target.checked)} /> I agree to Aakash Bank checking my credit report with a credit bureau for this application.</label>
                      )}
                      <button className="btn primary" onClick={verifyKyc} disabled={busy}>{busy ? "Checking…" : "Verify with DigiLocker (simulated)"}</button>
                    </>
                  )}
                </div>
                {app.decision && <DecisionPanel app={app} card={card.name} busy={busy} onAccept={() => act("accept_offer")} onActivate={() => act("activate")} />}
                {error && <div className="error">{error}</div>}
                <p className="small">Questions: {CONTACT.phone} ({CONTACT.hours}).</p>
              </>
            ) : (
              <form onSubmit={submit} className="panel form">
                <h3>1. Your details</h3>
                <div className="form-grid">
                  {FIELDS.map((f) => (
                    <label key={f.key}>
                      <span>{f.label}{app.fields[f.key] ? " · from your call" : ""}</span>
                      <input value={fields[f.key] ?? ""} placeholder={f.placeholder} onChange={(e) => {
                        if (!startedRef.current) {
                          startedRef.current = true;
                          void fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "app", id: params.id, step: "form_started" }) });
                        }
                        setFields({ ...fields, [f.key]: e.target.value });
                      }} />
                    </label>
                  ))}
                  <label>
                    <span>Mobile (verified on call)</span>
                    <input value={app.fields.mobile ?? ""} disabled />
                  </label>
                </div>

                <h3>2. Identity verification</h3>
                <p className="muted small">In a real application you would verify PAN and Aadhaar securely through DigiLocker or Video KYC. Riya never asks for these on a call.</p>
                <button type="button" className={`btn ${kyc ? "" : "primary"}`} onClick={() => setKyc(true)} disabled={kyc}>
                  {kyc ? "✓ Verified (simulated)" : "Verify with DigiLocker (simulated)"}
                </button>

                <h3>3. Key terms (MITC)</h3>
                <ul className="small">
                  <li>Joining fee ₹{card.joiningFee.toLocaleString("en-IN")} + GST; annual fee ₹{card.annualFee.toLocaleString("en-IN")} + GST. {card.feeWaiver}.</li>
                  <li>Interest-free period up to 50 days if the previous bill is paid in full. Finance charges 3.6% a month (43.2% a year) on unpaid balances.</li>
                  <li>Late fee ₹0 to ₹1,100 depending on the balance; 18% GST on all fees and charges.</li>
                  <li>Cash withdrawal fee 2.5% (minimum ₹500), interest from the day of withdrawal.</li>
                  <li>You can close the card any time with no closure charge once dues are cleared.</li>
                </ul>
                <label className="check"><input type="checkbox" checked={consents.mitc} onChange={(e) => setConsents({ ...consents, mitc: e.target.checked })} /> I have read the key terms (MITC) and fees above.</label>
                {card.minCreditScore !== null && (
                  <label className="check"><input type="checkbox" checked={consents.bureau} onChange={(e) => setConsents({ ...consents, bureau: e.target.checked })} /> I agree to Aakash Bank checking my credit report with a credit bureau for this application.</label>
                )}
                <label className="check"><input type="checkbox" checked={consents.terms} onChange={(e) => setConsents({ ...consents, terms: e.target.checked })} /> I explicitly request this credit card and agree to the terms and the privacy notice.</label>
                {error && <div className="error">{error}</div>}
                <button className="btn primary big" type="submit">Submit application</button>
                <p className="muted small center">🔒 Nothing to pay now. Any joining fee is charged only if your card is approved. Submitting checks your eligibility; it does not commit you to take the card.</p>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}

/** What the customer sees after the bank's decision: approved with limit and card status, under review,
 *  an alternative card they qualify for (issued only if they accept), or a decline with reasons. */
function DecisionPanel({ app, card, busy, onAccept, onActivate }: { app: AppView; card: string; busy: boolean; onAccept: () => void; onActivate: () => void }) {
  const d = app.decision!;
  const i = app.issue;
  if (d.outcome === "approved")
    return (
      <div className="panel decision ok">
        <h3>🎉 Approved: {card}</h3>
        <p>Credit limit <b>{inr(d.limit)}</b>. {!i ? "Your card is being issued." : i.status === "active" ? `Your card ends in ${i.last4}.` : i.status === "closed" ? "" : `Your card ending ${i.last4} has been issued and is on its way.`}</p>
        {i && i.status !== "active" && i.status !== "closed" && (
          <>
            <p className="muted small">When it arrives, activate it with a one-time password sent to your registered mobile. Cards not activated within 30 days of issue are closed, as per RBI rules.</p>
            <button className="btn primary" onClick={onActivate} disabled={busy}>Activate card (OTP simulated)</button>
          </>
        )}
        {i?.status === "active" && <p><b>✓ Card active.</b> You can now use it, and set limits for online, international and contactless use in the app.</p>}
        {i?.status === "closed" && <p className="muted">This card was closed: {i.closedReason}.</p>}
      </div>
    );
  if (d.outcome === "referred")
    return (
      <div className="panel decision">
        <h3>Under review</h3>
        <p>{d.reasons.join(" ")} We&apos;ll message you as soon as there is a decision.</p>
      </div>
    );
  if (d.outcome === "counter_offer")
    return (
      <div className="panel decision">
        <h3>We can&apos;t approve the {card} right now</h3>
        <ul>{d.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        <p>You do qualify for the <b>{d.offerCard}</b>, with a credit limit of <b>{inr(d.limit)}</b>. We&apos;ll issue it only if you choose to accept it.</p>
        <button className="btn primary" onClick={onAccept} disabled={busy}>Accept the {d.offerCard}</button> <a className="btn" href={`/cards/${CARDS.find((c) => c.name === d.offerCard)?.id ?? ""}`} target="_blank">See its fees first</a>
      </div>
    );
  return (
    <div className="panel decision no">
      <h3>We&apos;re unable to approve this application at present</h3>
      <ul>{d.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      <p className="small">You can get a free copy of your credit report from any credit bureau once a year. You can reapply after 3 months, or consider the Starter Secured Card, which is backed by a fixed deposit and needs no credit history.</p>
    </div>
  );
}
