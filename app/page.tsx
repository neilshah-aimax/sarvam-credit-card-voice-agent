import { CARDS } from "@/lib/knowledge";

// Homepage for the FICTIONAL Aakash Bank. All products, rates and fees are
// invented for this demo.

const fmt = (n: number) => (n === 0 ? "Free" : `₹${n.toLocaleString("en-IN")}`);

const OTHER_PRODUCTS: { section: string; id: string; items: { name: string; line: string; detail: string }[] }[] = [
  {
    section: "Accounts",
    id: "accounts",
    items: [
      { name: "Aakash Smart Savings", line: "Up to 3.5% interest a year*", detail: "Zero-balance digital account with free UPI, debit card and instant e-KYC opening." },
      { name: "Aakash Salary Plus", line: "Zero balance for salaried customers", detail: "Free add-on accident cover, overdraft up to one month's salary, priority service." },
      { name: "Aakash Current Account", line: "For shops and small businesses", detail: "Unlimited UPI collections, QR standee, GST-ready statements." },
    ],
  },
  {
    section: "Loans",
    id: "loans",
    items: [
      { name: "Personal Loan", line: "From 10.75% a year*", detail: "Up to ₹40 lakh, pre-approved offers for existing customers, money in your account in minutes." },
      { name: "Home Loan", line: "From 8.40% a year*", detail: "Tenure up to 30 years, balance transfer and top-up options, doorstep documentation." },
      { name: "Car and Two-wheeler Loan", line: "Up to 100% on-road funding*", detail: "Quick approvals at partner dealers, flexible EMIs." },
      { name: "Business Loan for MSMEs", line: "Working capital and term loans", detail: "Decisions in days using GST and bank-statement data." },
    ],
  },
  {
    section: "Deposits and investments",
    id: "invest",
    items: [
      { name: "Fixed Deposit", line: "Up to 7.25% a year*", detail: "From ₹5,000, tenures from 7 days to 10 years, extra 0.50% for senior citizens." },
      { name: "Recurring Deposit", line: "Save monthly from ₹500", detail: "Build a habit; auto-debit from your savings account." },
      { name: "Mutual Funds and SIPs", line: "Start from ₹500 a month", detail: "Curated funds, goal planning, all in the Aakash app." },
    ],
  },
  {
    section: "Insurance",
    id: "insurance",
    items: [
      { name: "Health Insurance", line: "Cover from ₹5 lakh", detail: "Cashless at network hospitals for you and your family." },
      { name: "Term Life Insurance", line: "Protect your family's future", detail: "High cover at affordable premiums, buy online in minutes." },
      { name: "Motor and Travel Insurance", line: "Instant policies", detail: "Renew your car or bike policy, or insure your next trip." },
    ],
  },
];

const LANGS = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "हिंदी" },
  { code: "mr-IN", label: "मराठी" },
  { code: "gu-IN", label: "ગુજરાતી" },
];

export default function Home() {
  return (
    <div className="site">
      <div className="demo-bar">Demo website: Aakash Bank is a fictional bank. Products, rates and fees are illustrative only.</div>

      <header className="site-nav">
        <a className="logo" href="/">
          <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
            <circle cx="16" cy="16" r="15" fill="#1f5eff" />
            <path d="M8 22 L16 8 L24 22 Z" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="16" cy="18" r="2.2" fill="#ffd166" />
          </svg>
          Aakash Bank
        </a>
        <nav>
          <a href="#cards">Credit cards</a>
          <a href="#accounts">Accounts</a>
          <a href="#loans">Loans</a>
          <a href="#invest">Deposits</a>
          <a href="#insurance">Insurance</a>
          <a href="/help">Help and FAQs</a>
        </nav>
        <a className="btn primary" href="/talk">Talk to Riya</a>
      </header>

      <section className="hero">
        <div className="hero-text">
          <h1>Banking that speaks your language</h1>
          <p>
            Accounts, cards, loans and insurance for every Indian, in the language you are most comfortable with. Not sure which credit card suits
            you? Ask Riya, our AI voice assistant. She'll understand how you spend and recommend the right card in two minutes.
          </p>
          <div className="hero-cta">
            <a className="btn primary big" href="/talk">🎙 Talk to Riya about credit cards</a>
          </div>
          <div className="hero-langs">
            <span>Start in:</span>
            {LANGS.map((l) => (
              <a key={l.code} className="chip" href={`/talk?lang=${l.code}`}>{l.label}</a>
            ))}
          </div>
        </div>
        <div className="hero-card" aria-hidden="true">
          <div className="riya">
            <div className="riya-orb" />
            <div>
              <b>Riya</b>
              <span>AI credit card expert</span>
            </div>
          </div>
          <div className="riya-bubble">Good morning! I'm Riya, an AI assistant, not a human. May I know your name?</div>
          <div className="riya-bubble you">Mujhe travel ke liye lounge access wala card chahiye.</div>
          <div className="riya-bubble">The Aakash Travel Plus Card gives 4 lounge visits a quarter and a 2% forex markup…</div>
        </div>
      </section>

      <section className="section" id="cards">
        <div className="section-head">
          <h2>Credit cards</h2>
          <p>Five cards, from your first card to premium travel. Ask Riya which one fits you.</p>
        </div>
        <div className="card-grid">
          {CARDS.map((c) => (
            <article className={`cc cc-${c.id}`} key={c.id}>
              <div className="cc-face">
                <span className="cc-bank">Aakash Bank</span>
                <span className="cc-name">{c.name.replace("Aakash ", "")}</span>
                <span className="cc-net">{c.network}</span>
              </div>
              <div className="cc-body">
                <p className="cc-tag">{c.tagline}</p>
                <ul>
                  {c.rewards.slice(0, 1).concat(c.benefits.slice(0, 2)).map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
                <div className="cc-fee">
                  <span>Annual fee: <b>{fmt(c.annualFee)}</b>{c.annualFee ? " + GST" : ""}</span>
                  <span className="muted small">{c.feeWaiver}</span>
                </div>
                <a className="btn" href={`/talk?card=${c.id}`}>Ask Riya about this card →</a>
              </div>
            </article>
          ))}
        </div>
      </section>

      {OTHER_PRODUCTS.map((s) => (
        <section className="section" id={s.id} key={s.id}>
          <div className="section-head">
            <h2>{s.section}</h2>
          </div>
          <div className="prod-grid">
            {s.items.map((p) => (
              <article className="prod" key={p.name}>
                <h3>{p.name}</h3>
                <p className="prod-line">{p.line}</p>
                <p className="muted small">{p.detail}</p>
              </article>
            ))}
          </div>
        </section>
      ))}

      <section className="cta-band">
        <div>
          <h2>Not sure which card is right for you?</h2>
          <p>Riya explains features, fees, rewards and eligibility, answers your questions, and can start your application or book a callback.</p>
        </div>
        <a className="btn primary big" href="/talk">Talk to Riya now</a>
      </section>

      <footer className="site-foot">
        <p>
          © Aakash Bank (fictional). Built as a demo of an AI voice agent on Sarvam AI. Customer care 1800-000-1234 (demo number). <a href="/help">Credit card FAQs</a> · <a href="/console">Staff console</a>. *All rates, fees and products on this site are illustrative
          and do not represent any real bank's offers.
        </p>
      </footer>
    </div>
  );
}
