import { FUNNEL, SIDE } from "@/lib/funnel";

type Props = {
  reached: number[]; // customers who completed each FUNNEL step
  here: number[]; // customers whose furthest step is this one
  side: Record<string, number>;
  selected?: string;
  href: (step: string) => string;
};

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** The acquisition funnel as a funnel: each stage's bar narrows with the customers who got that far. */
export function FunnelChart({ reached, here, side, selected, href }: Props) {
  const top = Math.max(1, reached[0] ?? 0);
  // The step that loses the most customers, to point the team at it.
  let worst = -1;
  let worstLoss = 0;
  for (let i = 0; i < FUNNEL.length - 1; i++) {
    const loss = reached[i] - reached[i + 1];
    if (reached[i] > 0 && loss > worstLoss) {
      worstLoss = loss;
      worst = i;
    }
  }
  return (
    <div className="fnl-wrap">
      <div className="fnl-summary">
        <div><span>Leads</span><b>{reached[0]}</b></div>
        <div><span>Applications submitted</span><b>{reached[5]}</b><small>{pct(reached[5], reached[0])}% of leads</small></div>
        <div><span>Approved</span><b>{reached[7]}</b><small>{pct(reached[7], reached[6])}% of verified</small></div>
        <div><span>Converted (activated)</span><b>{reached[9]}</b><small>{pct(reached[9], reached[0])}% of leads</small></div>
        {worst >= 0 && (
          <div className="fnl-alert"><span>Biggest drop-off</span><b>{FUNNEL[worst].label} → {FUNNEL[worst + 1].label}</b><small>{worstLoss} customers ({pct(worstLoss, reached[worst])}%) lost here</small></div>
        )}
      </div>
      <div className="fnl">
        {FUNNEL.map((f, i) => {
          const w = Math.max(6, pct(reached[i], top));
          const conv = i === 0 ? null : pct(reached[i], reached[i - 1]);
          return (
            <div key={f.key}>
              <a href={href(f.key)} className={`fnl-row ${selected === f.key ? "sel" : ""}`} title={`${f.what}. Click to see the ${here[i]} customers who are at this stage now.`}>
                <span className="fnl-label">
                  <b>{f.label}</b>
                  <small>{f.what}</small>
                </span>
                <span className="fnl-track">
                  <span className="fnl-bar" style={{ width: `${w}%`, opacity: 1 - i * 0.06 }}>
                    <b>{reached[i]}</b>
                  </span>
                </span>
                <span className="fnl-stats">
                  {conv === null ? <b>100%</b> : <b>{conv}%</b>}
                  <small>{conv === null ? "of leads" : "from previous step"}</small>
                </span>
                <span className="fnl-here">{here[i]} here now →</span>
              </a>
              {i < FUNNEL.length - 1 && reached[i] - reached[i + 1] > 0 && (
                <div className={`fnl-drop ${i === worst ? "worst" : ""}`}>↓ {reached[i] - reached[i + 1]} dropped off ({pct(reached[i] - reached[i + 1], reached[i])}%)</div>
              )}
            </div>
          );
        })}
      </div>
      <div className="fnl-side">
        <span className="muted small">Outside the main path:</span>
        {SIDE.map((x) => (
          <a key={x.key} href={href(x.key)} className={`chip ${selected === x.key ? "on" : ""}`}>
            {x.label} <b>{side[x.key] ?? 0}</b>
          </a>
        ))}
      </div>
    </div>
  );
}
