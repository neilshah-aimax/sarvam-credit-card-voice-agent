import type { Metadata } from "next";
import { CARDS, FAQ, FAQ_CATEGORIES } from "@/lib/knowledge";
import { CONTACT } from "@/lib/greetings";
import { FaqSearch } from "./FaqSearch";
import { CardTree } from "./CardTree";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = { title: "Credit card help and FAQs | Aakash Bank" };

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export default function Help() {
  return (
    <div className="site">
      <div className="demo-bar">Aakash Bank is a fictional bank. All products, fees and terms on this page are illustrative.</div>
      <header className="site-nav">
        <Logo />
        <nav>
          <a href="/#cards">Credit cards</a>
          <a href="/help">Help and FAQs</a>
        </nav>
        <a className="btn primary" href="/talk">Talk to Riya</a>
      </header>
      <main className="wrap help">
        <h1>Credit card help and FAQs</h1>
        <p className="muted">
          Answers to common questions about Aakash Bank credit cards. Riya, our AI assistant, answers from this same page, so what she tells you on a
          call matches what you read here.
        </p>

        <CardTree />

        <section className="panel">
          <h2>Fees at a glance</h2>
          <div className="table-wrap">
            <table className="crm">
              <thead>
                <tr><th>Card</th><th>Joining fee</th><th>Annual fee</th><th>Fee waiver</th><th>Who it suits</th></tr>
              </thead>
              <tbody>
                {CARDS.map((c) => (
                  <tr key={c.id}>
                    <td><b>{c.name}</b><br /><span className="muted small">{c.network}</span></td>
                    <td>{c.joiningFee ? inr(c.joiningFee) : "Free"}</td>
                    <td>{c.annualFee ? inr(c.annualFee) : "Free"}</td>
                    <td className="small">{c.feeWaiver}</td>
                    <td className="small">{c.tagline}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">18% GST applies to all fees and charges. Interest of 3.6% a month (43.2% a year) applies only to amounts not paid in full by the due date.</p>
        </section>

        <FaqSearch categories={[...FAQ_CATEGORIES]} items={FAQ.map((f) => ({ id: f.id, q: f.q, a: f.a, category: f.category ?? "Help and complaints", tags: f.tags }))} />

        <section className="panel">
          <h2>Still need help?</h2>
          <p>
            Call <b>{CONTACT.phone}</b> (toll-free), {CONTACT.hours}. Card blocking is available 24x7. Email {CONTACT.email}, or{" "}
            <a href="/talk">talk to Riya</a>.
          </p>
          <p className="muted small">Aakash Bank will never ask for your OTP, CVV, PIN, full card number or passwords.</p>
        </section>
      </main>
    </div>
  );
}
