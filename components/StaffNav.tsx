import { storageMode } from "@/lib/store";
import { Logo } from "@/components/Logo";

export type StaffSection = "console" | "monitor" | "crm" | "calls" | "analytics" | "followups" | "decisions" | "callbacks" | "inbox" | "evals";

// Each staff page is one of the systems Riya is connected to on a call.
export const SYSTEMS: { id: StaffSection; href: string; label: string; what: string }[] = [
  { id: "console", href: "/console", label: "Overview", what: "Map of everything Riya is connected to" },
  { id: "monitor", href: "/monitor", label: "Live call monitor", what: "Supervisor view: compliance checks, timings and tool use, turn by turn" },
  { id: "crm", href: "/crm", label: "CRM database", what: "Customer records and the sales funnel. Riya reads and writes it on every call" },
  { id: "calls", href: "/calls", label: "Call records", what: "Recordings as transcripts, with post-call analysis" },
  { id: "analytics", href: "/analytics", label: "Analytics", what: "Customer scores, conversion, response times and compliance trends" },
  { id: "followups", href: "/followups", label: "Follow-ups and reminders", what: "Links sent, whether they were opened, where each customer stopped, and the reminders going out" },
  { id: "decisions", href: "/decisions", label: "Credit decisions", what: "Simulated bureau check, rules, limits, credit officer queue, card issuance and activation" },
  { id: "callbacks", href: "/callbacks", label: "Callback scheduler", what: "Callbacks Riya booked, and their reminders" },
  { id: "inbox", href: "/inbox", label: "Messaging gateway", what: "SMS and email Riya sent: application, payment and callback links" },
  { id: "evals", href: "/evals", label: "Test suite", what: "Scored scripted conversations replayed against the live agent" },
];

export function StaffNav({ active }: { active: StaffSection }) {
  return (
    <header className="staff-nav">
      <Logo href="/console" size={26} suffix="Riya Ops" />
      <span className="pill">The systems behind Riya · staff only</span>
      <nav>
        {SYSTEMS.map((s) => (
          <a key={s.id} className={active === s.id ? "on" : ""} href={s.href} title={s.what}>{s.label}</a>
        ))}
        <a href="/help" title="The FAQ document Riya answers from">Knowledge base ↗</a>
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
