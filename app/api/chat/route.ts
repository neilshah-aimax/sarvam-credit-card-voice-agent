import { NextRequest, NextResponse } from "next/server";
import { GREETING, SYSTEM_PROMPT } from "@/lib/prompt";
import { MODELS, cleanForSpeech } from "@/lib/sarvam";
import { TOOL_SPECS, runTool, type ToolEvent } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Msg = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

const ENDPOINT = process.env.SARVAM_CHAT_URL ?? "https://api.sarvam.ai/v2/chat/completions";
let workingAttempt = 0;

async function callLLM(messages: Msg[]): Promise<{ message: Msg; model: string }> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error("SARVAM_API_KEY is not set");

  // Try the voice-tuned model first with thinking off (lowest latency);
  // fall back gracefully if a parameter or model isn't accepted.
  const attempts: Record<string, unknown>[] = [
    { model: MODELS.llm, reasoning_effort: "none" },
    { model: MODELS.llm },
    { model: MODELS.llmFallback, reasoning_effort: "none" },
    { model: MODELS.llmFallback },
  ];
  // Start from the last configuration that worked, so failed options aren't retried every turn.
  const ordered = [...attempts.slice(workingAttempt), ...attempts.slice(0, workingAttempt)];
  let lastErr = "";
  for (const extra of ordered) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-subscription-key": key },
      body: JSON.stringify({
        messages,
        tools: TOOL_SPECS,
        tool_choice: "auto",
        temperature: 0.4,
        max_tokens: 600,
        ...extra,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const message = data?.choices?.[0]?.message as Msg | undefined;
      if (message) {
        workingAttempt = attempts.indexOf(extra);
        return { message, model: String(extra.model) };
      }
      lastErr = "Empty response";
      continue;
    }
    lastErr = `${res.status} ${await res.text()}`;
    if (res.status === 403 || res.status === 429) break; // bad key or rate limit: retrying won't help
  }
  throw new Error(`LLM call failed: ${lastErr.slice(0, 500)}`);
}

export async function POST(req: NextRequest) {
  const t0 = Date.now();
  try {
    const body = (await req.json()) as { history?: { role: "user" | "assistant"; content: string }[] };
    const history = (body.history ?? []).slice(-24).filter((m) => m.content?.trim());

    const messages: Msg[] = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "assistant", content: GREETING },
      ...history.map((m) => ({ role: m.role, content: m.content })),
    ];

    const events: ToolEvent[] = [];
    let model = MODELS.llm;
    // Agent loop: the model may call tools (knowledge search, recommendations,
    // lead capture) several times before it produces the spoken reply.
    for (let step = 0; step < 5; step++) {
      const { message, model: used } = await callLLM(messages);
      model = used;
      const calls = message.tool_calls ?? [];
      if (!calls.length) {
        const reply = cleanForSpeech(message.content ?? "") || "Sorry, could you say that again?";
        return NextResponse.json({ reply, events, model, ms: Date.now() - t0 });
      }
      messages.push({ role: "assistant", content: message.content ?? "", tool_calls: calls });
      for (const call of calls) {
        const result = await runTool(call.function.name, call.function.arguments, events);
        messages.push({ role: "tool", tool_call_id: call.id, content: result });
      }
    }
    return NextResponse.json({
      reply: "Let me have a specialist call you back on that. Would that be okay?",
      events,
      model,
      ms: Date.now() - t0,
    });
  } catch (err) {
    console.error("Chat error", err);
    return NextResponse.json({ error: "The assistant is unavailable right now." }, { status: 502 });
  }
}
