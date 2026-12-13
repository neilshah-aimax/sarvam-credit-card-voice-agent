import { NextRequest, NextResponse } from "next/server";
import { MODELS, sarvam } from "@/lib/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Staff-only test harness (behind the staff passcode): speaks a CUSTOMER's line in a chosen Bulbul voice
// and language, then transcribes that audio with exactly the settings Riya's own speech-to-text uses.
// It lets a scripted test call exercise accents, code-mixing and pronunciation end to end, not just text.
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { text?: string; lang?: string; speaker?: string; pace?: number };
  const text = String(body.text ?? "").slice(0, 500);
  if (!text) return NextResponse.json({ error: "No text" }, { status: 400 });
  try {
    const t0 = Date.now();
    const tts = await sarvam().textToSpeech.convert({
      text,
      language_code: (body.lang ?? "hi-IN") as never,
      model: MODELS.tts as never,
      speaker: String(body.speaker ?? "ratan").toLowerCase() as never,
      pace: Math.min(1.5, Math.max(0.7, Number(body.pace ?? 1))),
      speech_sample_rate: 16000 as never,
    });
    const ttsMs = Date.now() - t0;
    const wav = Buffer.concat(tts.audios.map((a) => Buffer.from(a, "base64")));
    const t1 = Date.now();
    const stt = await sarvam().speechToText.transcribe({
      file: new File([wav], "customer.wav", { type: "audio/wav" }),
      model: MODELS.stt as never,
      mode: "codemix" as never,
      language_code: "unknown" as never,
    });
    return NextResponse.json({
      transcript: (stt.transcript ?? "").trim(),
      language: stt.language_code ?? null,
      seconds: Math.round(((wav.byteLength - 44) / 32000) * 10) / 10,
      ttsMs,
      sttMs: Date.now() - t1,
    });
  } catch (err) {
    return NextResponse.json({ error: String(err instanceof Error ? err.message : err).slice(0, 300) }, { status: 502 });
  }
}
