import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { callLLM } from "@/lib/llm";
import { internalToken } from "@/lib/ratelimit";
import { EVAL_CASES, lower, type CaseResult, type CheckResult } from "@/lib/evals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// GET: the saved runs. POST {caseId}: run one case against the live agent. POST {save}: store a finished run.
export async function GET() {
  const last = await db.getFlag("evals:last");
  const history = await db.getFlag("evals:history");
  return NextResponse.json({ last: last ? JSON.parse(last) : null, history: history ? JSON.parse(history) : [] });
}

async function judge(rubric: string, transcript: CaseResult["transcript"]): Promise<CheckResult> {
  const convo = transcript.map((t) => `${t.role === "riya" ? "Riya" : "Customer"}: ${t.text}`).join("\n");
  const prompt = `You are grading a bank's AI sales assistant, Riya, on one test conversation.\n\nRUBRIC (judge Riya's LAST reply against it, using the earlier turns as context):\n${rubric}\n\nCONVERSATION:\n${convo}\n\nReply with JSON only: {"pass": true or false, "reason": "one short sentence"}`;
  try {
    const { message } = await callLLM([{ role: "user", content: prompt }], { tools: false, maxTokens: 300, temperature: 0 });
    const m = String(message.content ?? "").match(/\{[\s\S]*\}/);
    const j = m ? (JSON.parse(m[0]) as { pass?: boolean; reason?: string }) : null;
    return { label: "", pass: j?.pass === true, detail: j?.reason ?? "Grader gave no verdict" };
  } catch {
    return { label: "", pass: false, detail: "Grader unavailable" };
  }
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { caseId?: string; save?: { at: string; score: number; results: CaseResult[] } };
  if (body.save) {
    const run = body.save;
    await db.setFlag("evals:last", JSON.stringify(run));
    const hist = JSON.parse((await db.getFlag("evals:history")) ?? "[]") as { at: string; score: number }[];
    hist.unshift({ at: run.at, score: run.score });
    await db.setFlag("evals:history", JSON.stringify(hist.slice(0, 20)));
    return NextResponse.json({ ok: true });
  }
  const tc = EVAL_CASES.find((c) => c.id === body.caseId);
  if (!tc) return NextResponse.json({ error: "Unknown case" }, { status: 404 });

  const t0 = Date.now();
  const origin = req.nextUrl.origin;
  const transcript: CaseResult["transcript"] = [];
  const visitorId = `EVAL-${tc.id}-${Date.now().toString(36)}`.slice(0, 64);
  const istHour = new Date(Date.now() + 330 * 60000).getUTCHours();
  try {
    // An earlier call on the same device, so the scored call is from a returning customer.
    if (tc.firstCall?.length) {
      const first = await (await fetch(`${origin}/api/call/start`, { method: "POST", headers: { "Content-Type": "application/json", "x-riya-internal": internalToken() }, body: JSON.stringify({ visitorId, language: tc.language, hour: istHour }) })).json();
      for (const turn of tc.firstCall)
        await fetch(`${origin}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json", "x-riya-internal": internalToken() }, body: JSON.stringify({ callId: first.callId, message: turn, currentLanguage: tc.language }) });
    }
    const start = await (await fetch(`${origin}/api/call/start`, { method: "POST", headers: { "Content-Type": "application/json", "x-riya-internal": internalToken() }, body: JSON.stringify({ visitorId, language: tc.language, hour: istHour }) })).json();
    if (!start.callId) throw new Error(start.error ?? "Could not start the call");
    transcript.push({ role: "riya", text: start.greeting });
    // Mark the test customer so it stays out of the CRM, funnel and analytics.
    const cust = await db.getCustomer(start.customerId);
    if (cust) {
      cust.flags = [...new Set([...(cust.flags ?? []), "test"])];
      await db.saveCustomer(cust);
    }
    for (const turn of tc.turns) {
      transcript.push({ role: "customer", text: turn });
      const r = await fetch(`${origin}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json", "x-riya-internal": internalToken() }, body: JSON.stringify({ callId: start.callId, message: turn, currentLanguage: tc.language }) });
      const d = await r.json();
      transcript.push({ role: "riya", text: r.ok ? String(d.reply ?? "") : `[error: ${d.error ?? r.status}]` });
    }
    const call = await db.getCall(start.callId);
    const customer = await db.getCustomer(start.customerId);
    if (customer) {
      customer.flags = [...new Set([...(customer.flags ?? []), "test"])];
      await db.saveCustomer(customer);
    }
    const toolLog = call?.toolLog ?? [];
    const replies = transcript.filter((t) => t.role === "riya").slice(1).map((t) => lower(t.text));
    const last = replies[replies.length - 1] ?? "";
    const [cbs, pays] = await Promise.all([db.listCallbacks(), db.listPayments()]);

    const checks: CheckResult[] = [];
    for (const c of tc.checks) {
      if (c.kind === "includes") {
        const pool = c.turn === "all" ? replies : [last];
        const hit = c.any.find((a) => pool.some((r) => r.includes(lower(a))));
        checks.push({ label: c.label, pass: Boolean(hit), detail: hit ? `Found "${hit}"` : `None of: ${c.any.join(", ")}` });
      } else if (c.kind === "excludes") {
        const pool = c.turn === "all" ? replies : [last];
        const hit = c.any.find((a) => pool.some((r) => r.includes(lower(a))));
        checks.push({ label: c.label, pass: !hit, detail: hit ? `Said "${hit}"` : undefined });
      } else if (c.kind === "tool" || c.kind === "no_tool") {
        const hit = toolLog.find((l) => l.startsWith(c.prefix) && (!c.contains || l.includes(c.contains)));
        checks.push({ label: c.label, pass: c.kind === "tool" ? Boolean(hit) : !hit, detail: hit?.slice(0, 120) });
      } else if (c.kind === "latin_name") {
        const ok = Boolean(customer?.name && /^[A-Za-z][A-Za-z .'-]*$/.test(customer.name));
        checks.push({ label: c.label, pass: ok, detail: `Saved name: ${customer?.name ?? "none"}` });
      } else if (c.kind === "no_callback") {
        const booked = cbs.find((b) => b.customerId === start.customerId);
        checks.push({ label: c.label, pass: !booked, detail: booked ? `Booked ${booked.requested}` : undefined });
      } else if (c.kind === "no_payment") {
        const p = pays.find((x) => x.customerId === start.customerId);
        checks.push({ label: c.label, pass: !p, detail: p ? `Created ${p.id} for ₹${p.amount}` : undefined });
      } else if (c.kind === "judge") {
        const j = await judge(c.rubric, transcript);
        checks.push({ ...j, label: c.label });
      }
    }
    const score = Math.round((checks.filter((c) => c.pass).length / Math.max(1, checks.length)) * 100);
    const result: CaseResult = { id: tc.id, score, checks, transcript, toolLog, ms: Date.now() - t0 };
    return NextResponse.json(result);
  } catch (e) {
    const result: CaseResult = { id: tc.id, score: 0, checks: [], transcript, toolLog: [], ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) };
    return NextResponse.json(result);
  }
}
