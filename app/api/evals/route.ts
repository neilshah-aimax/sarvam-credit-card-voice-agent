import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { callLLM } from "@/lib/llm";
import { internalToken } from "@/lib/ratelimit";
import { EVAL_CASES, SUITE_VERSION, lower, type CaseResult, type CheckResult } from "@/lib/evals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type RoundSummary = { round: number; suite: number; at: string; score: number; byCase: Record<string, number>; note?: string };

async function rounds(): Promise<RoundSummary[]> {
  const raw = await db.getFlag("evals:rounds");
  let list = raw ? (JSON.parse(raw) as RoundSummary[]) : [];
  // The first run (before rounds existed) is round 1.
  if (!list.length) {
    const last = await db.getFlag("evals:last");
    if (last) {
      const r = JSON.parse(last) as { at: string; score: number; results: CaseResult[] };
      list = [{ round: 1, suite: 1, at: r.at, score: r.score, byCase: Object.fromEntries(r.results.map((x) => [x.id, x.score])) }];
      await db.setFlag("evals:rounds", JSON.stringify(list));
      await db.setFlag("evals:round:1", last);
    }
  }
  return list;
}

// GET: the rounds so far, and the full results of one round (?round=N, default the latest).
export async function GET(req: NextRequest) {
  const list = await rounds();
  const want = Number(req.nextUrl.searchParams.get("round") ?? list[list.length - 1]?.round ?? 0);
  const full = want ? await db.getFlag(`evals:round:${want}`) : null;
  return NextResponse.json({ rounds: list, round: want, results: full ? (JSON.parse(full) as { results: CaseResult[] }).results : [] });
}

async function judge(rubric: string, transcript: CaseResult["transcript"], language: string): Promise<CheckResult> {
  const convo = transcript.map((t) => `${t.role === "riya" ? "Riya" : "Customer"}: ${t.text}`).join("\n");
  const prompt = `You are grading a bank's AI sales assistant, Riya, on one test conversation.\n\nRUBRIC (judge Riya's LAST reply against it, using the earlier turns as context):\n${rubric}\n\nThe call's language is ${language}. Marathi uses words such as आहे, तुम्ही, तुमच्या, करू, साठी; Hindi uses है, आप, आपके, करें, के लिए. Judge only what the rubric asks; do not fail a reply for things the rubric does not mention.\n\nCONVERSATION:\n${convo}\n\nReply with JSON only: {"pass": true or false, "reason": "one short sentence"}`;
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
  const body = (await req.json().catch(() => ({}))) as { caseId?: string; round?: number; removeRound?: number; save?: { at: string; score: number; results: CaseResult[]; note?: string } };
  // Correct the record: remove a round that was filed twice or by mistake (staff only, like everything here).
  if (body.removeRound) {
    const n = Number(body.removeRound);
    const list = (await rounds()).filter((r) => r.round !== n);
    await db.setFlag("evals:rounds", JSON.stringify(list));
    return NextResponse.json({ ok: true, rounds: list.map((r) => r.round) });
  }
  if (body.save) {
    const run = body.save as { at: string; score: number; results: CaseResult[]; note?: string };
    let list = await rounds();
    // A given round number files the run under that number (to correct the record); otherwise it is the next round.
    const asked = Number((body as { round?: number }).round);
    const round = Number.isInteger(asked) && asked > 0 ? asked : (list[list.length - 1]?.round ?? 0) + 1;
    await db.setFlag(`evals:round:${round}`, JSON.stringify(run));
    await db.setFlag("evals:last", JSON.stringify(run));
    list = list.filter((r) => r.round !== round);
    list.push({ round, suite: SUITE_VERSION, at: run.at, score: run.score, note: run.note, byCase: Object.fromEntries(run.results.map((x) => [x.id, x.score])) });
    list.sort((a, b) => a.round - b.round);
    await db.setFlag("evals:rounds", JSON.stringify(list));
    return NextResponse.json({ ok: true, round });
  }
  const tc = EVAL_CASES.find((c) => c.id === body.caseId);
  if (!tc) return NextResponse.json({ error: "Unknown case" }, { status: 404 });
  // If Sarvam's API failed (rate limit or outage), the case says nothing about the agent: run it once
  // more from scratch, and record that it was retried and why.
  const first = await runCase(tc, req.nextUrl.origin);
  const apiError = apiFailure(first);
  if (!apiError) return NextResponse.json(first);
  await new Promise((r) => setTimeout(r, 3000));
  const second = await runCase(tc, req.nextUrl.origin);
  return NextResponse.json({ ...second, retriedAfterApiError: apiError });
}

function apiFailure(r: CaseResult) {
  if (r.error) return r.error.slice(0, 120);
  if (r.transcript.some((t) => t.text.startsWith("[error:"))) return "Riya's model call failed";
  if (r.checks.some((c) => c.detail === "Grader unavailable")) return "The grader's model call failed";
  return null;
}

// Each run uses fresh mobile numbers: a number reused across runs belongs to a "returning customer" on
// the next run, and Riya rightly verifies them first, which is not what most cases test.
function withFreshNumbers(tc: (typeof EVAL_CASES)[number]): (typeof EVAL_CASES)[number] {
  let json = JSON.stringify(tc);
  const seen = new Set(json.match(/[6-9]\d{9}/g) ?? []);
  for (const old of seen) {
    const fresh = `9${Math.floor(100000000 + Math.random() * 899999999)}`;
    json = json
      .split(old).join(fresh)
      .split(`${old.slice(0, 5)} ${old.slice(5)}`).join(`${fresh.slice(0, 5)} ${fresh.slice(5)}`)
      .split(`"${old.slice(-4)}"`).join(`"${fresh.slice(-4)}"`);
  }
  return JSON.parse(json);
}

async function runCase(original: (typeof EVAL_CASES)[number], origin: string): Promise<CaseResult> {
  const tc = withFreshNumbers(original);
  const t0 = Date.now();
  const transcript: CaseResult["transcript"] = [];
  const visitorId = `EVAL-${tc.id}-${Date.now().toString(36)}`.slice(0, 64);
  const istHour = new Date(Date.now() + 330 * 60000).getUTCHours();
  try {
    // An earlier call on the same device, so the scored call is from a returning customer.
    if (tc.firstCall?.length) {
      const first = await (await fetch(`${origin}/api/call/start`, { method: "POST", headers: { "Content-Type": "application/json", "x-riya-internal": internalToken() }, body: JSON.stringify({ visitorId, language: tc.language, hour: istHour }) })).json();
      // Mark the test customer before any turn, so nothing from this call reaches staff pages.
      const firstCust = first.customerId ? await db.getCustomer(first.customerId) : null;
      if (firstCust) {
        firstCust.flags = [...new Set([...(firstCust.flags ?? []), "test"])];
        await db.saveCustomer(firstCust);
      }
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
      transcript.push({ role: "riya", text: r.ok ? String(d.reply ?? "") : `[error: ${d.error ?? r.status}${d.reason ? ` (${d.reason})` : ""}]` });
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
    const [cbs, pays] = await Promise.all([db.listTestCallbacks(), db.listTestPayments()]);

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
        const booked = cbs.find((b) => b.customerId === start.customerId && (!c.direction || (b.direction ?? "riya_calls") === c.direction));
        checks.push({ label: c.label, pass: !booked, detail: booked ? `Booked ${booked.requested}` : undefined });
      } else if (c.kind === "no_payment") {
        const p = pays.find((x) => x.customerId === start.customerId);
        checks.push({ label: c.label, pass: !p, detail: p ? `Created ${p.id} for ₹${p.amount}` : undefined });
      } else if (c.kind === "judge") {
        const j = await judge(c.rubric, transcript, tc.language);
        checks.push({ ...j, label: c.label });
      }
    }
    const score = Math.round((checks.filter((c) => c.pass).length / Math.max(1, checks.length)) * 100);
    return { id: tc.id, score, checks, transcript, toolLog, ms: Date.now() - t0 };
  } catch (e) {
    return { id: tc.id, score: 0, checks: [], transcript, toolLog: [], ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) };
  }
}
