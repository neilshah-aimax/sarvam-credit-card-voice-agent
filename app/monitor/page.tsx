import { db } from "@/lib/store";
import { StaffNav, fmtDate, LANG_LABEL } from "@/components/StaffNav";
import { AutoRefresh } from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

export default async function MonitorList() {
  const [calls, customers] = await Promise.all([db.listCalls(), db.listCustomers()]);
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? "Unknown caller";
  const recent = calls.slice(0, 30);
  const isLive = (c: (typeof calls)[number]) => !c.endedAt && Date.now() - Date.parse(c.startedAt) < 30 * 60000;
  return (
    <div className="staff">
      <StaffNav active="monitor" />
      <AutoRefresh seconds={5} />
      <main className="staff-main">
        <h1>Live call monitor</h1>
        <p className="muted">
          A supervisor&apos;s view of each call as it happens: the compliance checks on every reply, how long each turn took, what Riya looked up, and the
          application she is filling in. Open a call side by side with the customer page during a demo.
        </p>
        <section className="panel">
          <table className="crm">
            <thead><tr><th>Status</th><th>Started</th><th>Customer</th><th>Language</th><th>Turns</th><th>Compliance</th><th></th></tr></thead>
            <tbody>
              {recent.length === 0 && <tr><td colSpan={7} className="muted">No calls yet.</td></tr>}
              {recent.map((c) => (
                <tr key={c.id}>
                  <td>{isLive(c) ? <span className="badge warn">● Live</span> : <span className="muted small">Ended</span>}</td>
                  <td className="small">{fmtDate(c.startedAt)}</td>
                  <td>{name(c.customerId)}</td>
                  <td>{LANG_LABEL[c.language] ?? c.language}</td>
                  <td>{c.transcript.length}</td>
                  <td>{c.compliance.filter((e) => e.severity !== "info").length ? `${c.compliance.filter((e) => e.severity !== "info").length} prevented` : "Clean"}</td>
                  <td><a href={`/monitor/${c.id}`}>Monitor →</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
