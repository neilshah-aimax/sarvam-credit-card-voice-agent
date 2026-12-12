import { NextRequest, NextResponse } from "next/server";
import { MODELS, sarvam } from "@/lib/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Speech-to-text: browser sends one utterance (16 kHz WAV, cut by the VAD),
// Saaras transcribes it. "codemix" keeps English words in English and Indic
// words in native script, which suits Hinglish speakers.
// Lightweight ping used by the page to warm this function before the first turn.
export async function GET() {
  return new Response(null, { status: 204 });
}

export async function POST(req: NextRequest) {
  const t0 = Date.now();
  try {
    const form = await req.formData();
    const file = form.get("audio");
    if (!(file instanceof Blob)) return NextResponse.json({ error: "No audio" }, { status: 400 });
    if (file.size > 2_000_000) return NextResponse.json({ error: "Audio too long" }, { status: 413 });

    const audioFile = new File([await file.arrayBuffer()], "utterance.wav", { type: "audio/wav" });
    const res = await sarvam().speechToText.transcribe({
      file: audioFile,
      model: MODELS.stt as never,
      mode: "codemix" as never,
      language_code: "unknown" as never,
    });
    return NextResponse.json({
      transcript: (res.transcript ?? "").trim(),
      language: res.language_code ?? null,
      ms: Date.now() - t0,
    });
  } catch (err) {
    console.error("STT error", err);
    return NextResponse.json({ error: "Speech-to-text failed" }, { status: 502 });
  }
}
