import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { sarvam } from "@/lib/sarvam";
import { MAYURA, TRANSLATE_LANGS, chunks, sourceOf } from "@/lib/translate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Translate a call transcript for QA (staff only). Saved, so each language is translated once per call.
export async function POST(req: NextRequest) {
  const { callId, target } = (await req.json().catch(() => ({}))) as { callId?: string; target?: string };
  if (!TRANSLATE_LANGS.some((l) => l.code === target)) return NextResponse.json({ error: "Unsupported language" }, { status: 400 });
  const call = callId ? await db.getCall(callId) : null;
  if (!call) return NextResponse.json({ error: "Call not found" }, { status: 404 });
  const key = `tr:${call.id}:${target}:${call.transcript.length}`;
  const saved = await db.getFlag(key);
  if (saved) return NextResponse.json({ turns: JSON.parse(saved), cached: true });

  const useMayura = MAYURA.has(target!);
  const one = async (text: string): Promise<string> => {
    const src = sourceOf(text, call.language);
    if (!useMayura && src === target) return text;
    const parts = chunks(text, useMayura ? 900 : 1900);
    const out: string[] = [];
    for (const p of parts) {
      const r = await sarvam().text.translate({
        input: p,
        source_language_code: (useMayura ? "auto" : src) as never,
        target_language_code: target as never,
        model: (useMayura ? "mayura:v1" : "sarvam-translate:v1") as never,
        mode: "formal" as never,
      });
      out.push(String((r as { translated_text?: string }).translated_text ?? p));
    }
    return out.join(" ");
  };
  try {
    // Four turns at a time keeps within Sarvam's rate limits.
    const texts = call.transcript.map((t) => t.content);
    const result: string[] = new Array(texts.length);
    let i = 0;
    await Promise.all(
      [0, 1, 2, 3].map(async () => {
        while (i < texts.length) {
          const n = i++;
          result[n] = texts[n].trim() ? await one(texts[n]).catch(() => texts[n]) : texts[n];
        }
      }),
    );
    await db.setFlag(key, JSON.stringify(result));
    return NextResponse.json({ turns: result });
  } catch (e) {
    console.error("translate", e);
    return NextResponse.json({ error: "Translation failed" }, { status: 502 });
  }
}
