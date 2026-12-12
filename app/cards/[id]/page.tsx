import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CARDS, FAQ } from "@/lib/knowledge";
import { CONTACT } from "@/lib/greetings";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function generateMetadata({ params }: { params: { id: string } }): Metadata {
  const c = CARDS.find((x) => x.id === params.id);
  return { title: c ? `${c.name}: key facts | Aakash Bank` : "Card not found" };
}

// The page Riya shares when a customer asks for a card's details (key facts and charges).
export default function CardFacts({ params }: { params: { id: string } }) {
  const c = CARDS.find((x) => x.id === params.id);
  if (!c) notFound();
  const charges = ["late-fee", "interest-rate", "cash-advance", "forex", "rent-wallet", "over-limit"].map((id) => FAQ.find((f) => f.id === id)).filter(Boolean);
  return (
    <div className="site">
      <div className="demo-bar">Aakash Bank is a fictional bank. All products, fees and terms on this page are illustrative.</div>
      <header className="site-nav">
        <a className="logo" href="/">Aakash Bank</a>
        <nav>
          <a href="/#cards">Credit cards</a>
          <a href="/help">Help and FAQs</a>
        </nav>
        <a className="btn primary" href={`/talk?card=${c.id}`}>Ask Riya about this card</a>
      </header>
      <main className="wrap keyfacts">
        <div>
          <h1>{c.name}</h1>
          <p className="muted">{c.tagline} · {c.network}</p>
        </div>
        <section className="panel">
          <h2>Fees</h2>
          <div className="kv">
            <span>Joining fee</span><b>{c.joiningFee ? `${inr(c.joiningFee)} + GST` : "Free"}</b>
            <span>Annual fee</span><b>{c.annualFee ? `${inr(c.annualFee)} + GST` : "Free"}</b>
            <span>Fee waiver</span><b>{c.feeWaiver}</b>
            <span>Interest</span><b>3.6% a month (43.2% a year), only on amounts not paid in full by the due date</b>
          </div>
        </section>
        <section className="panel">
          <h2>Rewards and benefits</h2>
          <ul>{[...c.rewards, ...c.benefits].map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
        <section className="panel">
          <h2>Who can apply</h2>
          <p>
            {c.minCreditScore === null
              ? "Anyone aged 18 or over with a fixed deposit of ₹10,000 or more. No credit history needed."
              : `Salaried with net income of ${inr(c.minMonthlyIncomeSalaried)} a month or more, or self-employed with ITR income of ${inr(c.minAnnualIncomeSelfEmployed)} a year or more, and a credit score of about ${c.minCreditScore} or above. Approval is subject to the bank's assessment.`}
          </p>
          <p className="muted small">PAN is required for every credit card application. Identity is verified securely through DigiLocker or Video KYC, never on a sales call.</p>
        </section>
        <section className="panel">
          <h2>Other charges</h2>
          {charges.map((f) => (
            <p key={f!.id}><b>{f!.q}</b><br />{f!.a}</p>
          ))}
          <p className="muted small">18% GST applies to all fees and charges. The full Most Important Terms and Conditions are shown before you submit an application.</p>
        </section>
        <p>
          <a className="btn primary" href={`/talk?card=${c.id}`}>Talk to Riya about this card</a>{" "}
          <span className="muted small">or call {CONTACT.phone} ({CONTACT.hours})</span>
        </p>
      </main>
    </div>
  );
}
