import { NextRequest, NextResponse } from "next/server";
import { MODELS, cleanForSpeech, sarvam, ttsLanguageFor } from "@/lib/sarvam";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Text-to-speech: Bulbul voices one sentence at a time, so the browser can
// start playing the first sentence while later ones are still being generated.
export async function POST(req: NextRequest) {
  const t0 = Date.now();
  try {
    const { text, languageHint } = (await req.json()) as { text?: string; languageHint?: string };
    const clean = cleanForSpeech(text ?? "").slice(0, 2400);
    if (!clean) return NextResponse.json({ error: "No text" }, { status: 400 });

    const res = await sarvam().textToSpeech.convert({
      text: clean,
      language_code: ttsLanguageFor(clean, languageHint) as never,
      model: MODELS.tts as never,
      speaker: MODELS.ttsSpeaker as never,
      pace: 1.05,
      speech_sample_rate: 24000 as never,
      output_audio_codec: "mp3" as never,
      enable_preprocessing: true,
    });
    const audio = res.audios?.[0];
    if (!audio) return NextResponse.json({ error: "No audio returned" }, { status: 502 });
    return NextResponse.json({ audio, mime: "audio/mpeg", ms: Date.now() - t0 });
  } catch (err) {
    console.error("TTS error", err);
    return NextResponse.json({ error: "Text-to-speech failed" }, { status: 502 });
  }
}
