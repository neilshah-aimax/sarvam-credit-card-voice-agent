import { NextRequest, NextResponse } from "next/server";
import { MODELS, sarvam } from "@/lib/sarvam";
import { limited } from "@/lib/ratelimit";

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
  const blocked = await limited(req, "stt");
  if (blocked) return blocked;
  const t0 = Date.now();
  try {
    const form = await req.formData();
    const file = form.get("audio");
    if (!(file instanceof Blob)) return NextResponse.json({ error: "No audio" }, { status: 400 });
    if (file.size > 2_000_000) return NextResponse.json({ error: "Audio too long" }, { status: 413 });

    const bytes = await file.arrayBuffer();
    const seconds = Math.max(0, (bytes.byteLength - 44) / 32000); // 16 kHz, 16-bit mono WAV
    const transcribe = () =>
      sarvam().speechToText.transcribe({
        file: new File([bytes], "utterance.wav", { type: "audio/wav" }),
        model: MODELS.stt as never,
        mode: "codemix" as never,
        language_code: "unknown" as never,
      });
    // A short utterance normally comes back in well under a second. If Sarvam is slow on one request,
    // send a second one in parallel after a wait and use whichever answers first.
    const hedgeAfter = 2500 + seconds * 300;
    let retried = false;
    const first = transcribe();
    const res = await Promise.race([
      first,
      new Promise<Awaited<typeof first>>((resolve, reject) =>
        setTimeout(() => {
          retried = true;
          transcribe().then(resolve, reject);
        }, hedgeAfter),
      ),
    ]);
    if (retried) console.warn(`STT hedged after ${hedgeAfter} ms for ${seconds.toFixed(1)} s of audio`);
    return NextResponse.json({
      transcript: (res.transcript ?? "").trim(),
      language: res.language_code ?? null,
      ms: Date.now() - t0,
      seconds: Math.round(seconds * 10) / 10,
      hedged: retried,
    });
  } catch (err) {
    console.error("STT error", err);
    return NextResponse.json({ error: "Speech-to-text failed" }, { status: 502 });
  }
}
