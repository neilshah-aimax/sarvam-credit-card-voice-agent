// Lightweight retrieval (BM25) over the FAQ and card catalogue.
// Small enough to run in memory on every request, with no vector database needed.
// For a real bank's knowledge base you would swap this for embeddings plus a
// vector store; the agent's tool interface stays the same.

import { CARDS, FAQ } from "./knowledge.ts";

type Doc = { id: string; title: string; text: string; tokens: string[] };

const STOP = new Set(
  "a an the is are am be to of for on in and or with what how do does can i my me you your it this that if at by from much any have has will would should which who when there".split(" "),
);

export function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿ\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

function buildDocs(): Doc[] {
  const faqDocs = FAQ.map((f) => ({
    id: `faq:${f.id}`,
    title: f.q,
    text: `${f.q} ${f.a}`,
    tokens: tokenize(`${f.q} ${f.q} ${f.tags.join(" ")} ${f.tags.join(" ")} ${f.a}`),
  }));
  const cardDocs = CARDS.map((c) => {
    const text = [
      `${c.name}: ${c.tagline}.`,
      `Joining fee Rs ${c.joiningFee}, annual fee Rs ${c.annualFee} plus GST. ${c.feeWaiver}.`,
      `Rewards: ${c.rewards.join("; ")}.`,
      `Benefits: ${c.benefits.join("; ")}.`,
      c.minCreditScore === null
        ? "Eligibility: no credit history needed; backed by a fixed deposit."
        : `Eligibility: salaried net income Rs ${c.minMonthlyIncomeSalaried} a month or self-employed ITR Rs ${c.minAnnualIncomeSelfEmployed} a year, credit score about ${c.minCreditScore} or more.`,
      `Network: ${c.network}.`,
    ].join(" ");
    return { id: `card:${c.id}`, title: c.name, text, tokens: tokenize(`${c.name} ${c.name} ${c.bestFor.join(" ")} ${text}`) };
  });
  return [...faqDocs, ...cardDocs];
}

const DOCS = buildDocs();
const N = DOCS.length;
const avgLen = DOCS.reduce((s, d) => s + d.tokens.length, 0) / N;
const df = new Map<string, number>();
for (const d of DOCS) for (const t of new Set(d.tokens)) df.set(t, (df.get(t) ?? 0) + 1);

export function search(query: string, k = 3): { id: string; title: string; text: string; score: number }[] {
  const q = tokenize(query);
  const k1 = 1.4;
  const b = 0.75;
  const scored = DOCS.map((d) => {
    let score = 0;
    for (const term of q) {
      const n = df.get(term);
      if (!n) continue;
      const tf = d.tokens.filter((t) => t === term).length;
      if (!tf) continue;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * d.tokens.length) / avgLen)));
    }
    return { id: d.id, title: d.title, text: d.text, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, k);
}
