import { CARDS } from "@/lib/knowledge";
import { isFiltered, type CustomerFilter } from "@/lib/filters";
import { LANG_LABEL } from "@/components/StaffNav";

/** Filter bar for staff pages. A plain GET form, so filters live in the URL. */
export function Filters({ action, f, step, count, total }: { action: string; f: CustomerFilter; step?: string; count: number; total: number }) {
  return (
    <form className="filters panel" action={action} method="get">
      {step && <input type="hidden" name="step" value={step} />}
      <label>
        Search
        <input name="q" defaultValue={f.q} placeholder="Name, mobile, city" />
      </label>
      <label>
        Willingness ≥
        <select name="minWill" defaultValue={f.minWill ?? ""}>
          <option value="">Any</option>
          {[30, 50, 70, 85].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label>
        Sentiment ≥
        <select name="minSent" defaultValue={f.minSent ?? ""}>
          <option value="">Any</option>
          {[30, 50, 70, 85].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label>
        Language
        <select name="lang" defaultValue={f.lang ?? ""}>
          <option value="">All</option>
          {Object.entries(LANG_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>
        Card
        <select name="card" defaultValue={f.card ?? ""}>
          <option value="">All</option>
          {CARDS.map((c) => <option key={c.id} value={c.id}>{c.name.replace("Aakash ", "").replace(" Card", "")}</option>)}
        </select>
      </label>
      <label>
        Has
        <select name="has" defaultValue={f.has ?? ""}>
          <option value="">Anything</option>
          <option value="callback">Callback booked</option>
          <option value="application">Application</option>
          <option value="mobile">Mobile number</option>
        </select>
      </label>
      <label>
        Active in
        <select name="since" defaultValue={f.since ?? ""}>
          <option value="">All time</option>
          <option value="1">Last 24 hours</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>
      </label>
      <div className="filters-actions">
        <button className="btn primary" type="submit">Apply</button>
        {isFiltered(f) && <a className="btn" href={`${action}${step ? `?step=${step}` : ""}`}>Clear</a>}
      </div>
      <p className="muted small filters-count">{isFiltered(f) ? `${count} of ${total} customers match` : `${total} customers`}</p>
    </form>
  );
}
