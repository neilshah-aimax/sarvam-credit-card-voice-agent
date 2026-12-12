import { storageMode } from "@/lib/store";

export function StaffNav({ active }: { active: "crm" | "calls" | "inbox" }) {
  return (
    <header className="staff-nav">
      <a className="logo" href="/">Aakash Bank</a>
      <span className="pill">Staff · demo</span>
      <nav>
        <a className={active === "crm" ? "on" : ""} href="/crm">CRM</a>
        <a className={active === "calls" ? "on" : ""} href="/calls">Call transcripts</a>
        <a className={active === "inbox" ? "on" : ""} href="/inbox">SMS / email outbox</a>
        <a href="/talk">Talk to Riya</a>
      </nav>
      {storageMode === "memory" && <span className="warn-pill" title="Add Upstash Redis in Vercel Storage to keep data">Temporary storage</span>}
    </header>
  );
}

export const fmtDate = (s?: string) =>
  s ? new Date(s).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–";

export function Score({ value }: { value?: number }) {
  if (value === undefined || value === null) return <span className="muted">–</span>;
  const tone = value >= 66 ? "good" : value >= 40 ? "mid" : "low";
  return (
    <span className={`score ${tone}`}>
      <span className="sbar"><i style={{ width: `${value}%` }} /></span>
      <b>{value}</b>
    </span>
  );
}

export const LANG_LABEL: Record<string, string> = { "en-IN": "English", "hi-IN": "Hindi", "mr-IN": "Marathi", "gu-IN": "Gujarati" };

export function maskMobile(m?: string) {
  return m ? m.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2") : "";
}
