"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import type { Card } from "@/lib/knowledge";
import type { Application } from "@/lib/store";
import { CONTACT } from "@/lib/greetings";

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
  const [app, setApp] = useState<Application | null>(null);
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

  const verifyKyc = async () => {
    const r = await fetch(`/api/apply/${params.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "kyc" }) });
    const d = await r.json();
    if (r.ok) setApp(d.application);
  };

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
        <a className="back" href="/">← Aakash Bank</a>
        {error && !app && <div className="error">{error}</div>}
        {app && card && (
          <>
            <h1>{card.name} application</h1>
            <p className="muted">{done ? `Reference ${app.id}.` : `Pre-filled from your call with Riya. Check the details, complete the rest, and submit. Reference ${app.id}.`}</p>
            {done ? (
              <div className="panel lead">
                <h3>Application submitted{app.submittedVia === "call" ? " on your call with Riya" : ""}</h3>
                <p>Thank you. Your application {app.id} is under review; we will update you by SMS within 2 working days. Approval depends on the bank&apos;s assessment.</p>
                {app.submittedVia === "call" && (
                  <>
                    <div className="kv small">
                      {Object.entries(app.fields).filter(([k, v]) => v && k !== "language").map(([k, v]) => (
                        <Fragment key={k}><span>{k.replace(/_/g, " ")}</span><b>{k === "mobile" ? v.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2") : v}</b></Fragment>
                      ))}
                    </div>
                    <h3 style={{ marginTop: 16 }}>Last step: identity verification</h3>
                    <p className="muted small">Verify your PAN and Aadhaar securely through DigiLocker. Riya never asks for these on a call.</p>
                    <button className={`btn ${app.kycVerified ? "" : "primary"}`} onClick={verifyKyc} disabled={app.kycVerified}>
                      {app.kycVerified ? "✓ Identity verified (simulated)" : "Verify with DigiLocker (simulated)"}
                    </button>
                  </>
                )}
                <p className="small">Questions: {CONTACT.phone} ({CONTACT.hours}).</p>
              </div>
            ) : (
              <form onSubmit={submit} className="panel form">
                <h3>Your details</h3>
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

                <h3>Identity verification</h3>
                <p className="muted small">In a real application you would verify PAN and Aadhaar securely through DigiLocker or Video KYC. Riya never asks for these on a call.</p>
                <button type="button" className={`btn ${kyc ? "" : "primary"}`} onClick={() => setKyc(true)} disabled={kyc}>
                  {kyc ? "✓ Verified (simulated)" : "Verify with DigiLocker (simulated)"}
                </button>

                <h3>Key terms (MITC)</h3>
                <ul className="small">
                  <li>Joining fee ₹{card.joiningFee.toLocaleString("en-IN")} + GST; annual fee ₹{card.annualFee.toLocaleString("en-IN")} + GST. {card.feeWaiver}.</li>
                  <li>Interest-free period up to 50 days if the previous bill is paid in full. Finance charges 3.6% a month (43.2% a year) on unpaid balances.</li>
                  <li>Late fee ₹0 to ₹1,100 depending on the balance; 18% GST on all fees and charges.</li>
                  <li>Cash withdrawal fee 2.5% (minimum ₹500), interest from the day of withdrawal.</li>
                  <li>You can close the card any time with no closure charge once dues are cleared.</li>
                </ul>
                <label className="check"><input type="checkbox" checked={consents.mitc} onChange={(e) => setConsents({ ...consents, mitc: e.target.checked })} /> I have read the key terms (MITC) and fees above.</label>
                <label className="check"><input type="checkbox" checked={consents.bureau} onChange={(e) => setConsents({ ...consents, bureau: e.target.checked })} /> I agree to a credit bureau check for this application (optional in this demo).</label>
                <label className="check"><input type="checkbox" checked={consents.terms} onChange={(e) => setConsents({ ...consents, terms: e.target.checked })} /> I explicitly request this credit card and agree to the terms and the privacy notice.</label>
                {error && <div className="error">{error}</div>}
                <button className="btn primary big" type="submit">Submit application</button>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}
