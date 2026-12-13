import { db } from "@/lib/store";
import { StaffNav, Score, fmtDate, LANG_LABEL } from "@/components/StaffNav";

export const dynamic = "force-dynamic";

export default async function Calls() {
  const [allCalls, customers] = await Promise.all([db.listCalls(), db.listCustomers()]);
  // Calls made by the test suite stay on the Test suite page.
  const testIds = new Set(customers.filter((c) => c.flags?.includes("test")).map((c) => c.id));
  const calls = allCalls.filter((c) => !testIds.has(c.customerId));
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? "Unknown caller";
  return (
    <div className="staff">
      <StaffNav active="calls" />
      <main className="staff-main">
        <h1>Call records</h1>
        <section className="panel">
          <div className="table-wrap">
            <table className="crm">
              <thead><tr><th>When</th><th>Customer</th><th>Language</th><th>Turns</th><th>Sentiment</th><th>Willingness</th><th>Outcome</th><th>Compliance</th><th></th></tr></thead>
              <tbody>
                {calls.length === 0 && <tr><td colSpan={9} className="muted">No calls yet.</td></tr>}
                {calls.map((k) => (
                  <tr key={k.id}>
                    <td className="small">{fmtDate(k.startedAt)}</td>
                    <td><a href={`/crm/${k.customerId}`}>{name(k.customerId)}</a>{k.review?.status === "open" && <span className="badge bad">QA review</span>}</td>
                    <td>{LANG_LABEL[k.language] ?? k.language}</td>
                    <td>{k.transcript.length}</td>
                    <td><Score value={k.analytics?.sentiment} /></td>
                    <td><Score value={k.analytics?.willingness} /></td>
                    <td>{k.analytics?.outcome ?? (k.endedAt ? "–" : "In progress")}</td>
                    <td>{k.compliance.filter((e) => e.severity !== "info").length ? `${k.compliance.filter((e) => e.severity !== "info").length} prevented` : "Clean"}</td>
                    <td><a href={`/calls/${k.id}`}>Open →</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
