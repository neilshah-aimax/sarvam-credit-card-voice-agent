"use client";

import { useMemo, useState } from "react";

type Item = { id: string; q: string; a: string; category: string; tags: string[] };

export function FaqSearch({ categories, items }: { categories: string[]; items: Item[] }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter(
      (i) => (!cat || i.category === cat) && words.every((w) => `${i.q} ${i.a} ${i.tags.join(" ")}`.toLowerCase().includes(w)),
    );
  }, [items, query, cat]);

  return (
    <section className="panel">
      <h2>Frequently asked questions</h2>
      <input className="faq-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search, for example: late fee, lounge, EMI, lost card" aria-label="Search FAQs" />
      <div className="faq-cats">
        <button className={`lang ${cat === null ? "on" : ""}`} onClick={() => setCat(null)}>All</button>
        {categories.map((c) => (
          <button key={c} className={`lang ${cat === c ? "on" : ""}`} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>
      {categories
        .filter((c) => shown.some((i) => i.category === c))
        .map((c) => (
          <div key={c} className="faq-group">
            <h3>{c}</h3>
            {shown.filter((i) => i.category === c).map((i) => (
              <details key={i.id} id={i.id} open={query.length > 2}>
                <summary>{i.q}</summary>
                <p>{i.a}</p>
              </details>
            ))}
          </div>
        ))}
      {shown.length === 0 && <p className="muted">No matching questions. Try another word, or <a href="/talk">ask Riya</a>.</p>}
    </section>
  );
}
