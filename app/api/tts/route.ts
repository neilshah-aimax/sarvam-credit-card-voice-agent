import { NextRequest } from "next/server";
import { MODELS, cleanForSpeech, sarvam, ttsLanguageFor } from "@/lib/sarvam";
import { FILLERS } from "@/lib/fillers";
import { limited } from "@/lib/ratelimit";

// Fixed lines (the "one moment" fillers) are the same on every call, so the CDN keeps their audio
// instead of paying Bulbul to say them again.
const FIXED = new Set(Object.values(FILLERS).flatMap((l) => Object.values(l).flat()));

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Text-to-speech with STREAMING: Bulbul's audio is piped straight to the
// browser as it is generated, so playback starts after the first bytes arrive
// instead of after the whole clip. The browser plays it with a plain <audio>
// element pointing at this URL.
export async function GET(req: NextRequest) {
  const blocked = await limited(req, "tts");
  if (blocked) return blocked;
  const params = req.nextUrl.searchParams;
  if (params.get("warm")) return new Response(null, { status: 204 }); // keeps the function warm

  const text = cleanForSpeech(params.get("text") ?? "").slice(0, 1200);
  if (!text) return new Response("No text", { status: 400 });
  const hint = params.get("lang") ?? undefined;

  try {
    const res = await sarvam().textToSpeech.convertStream({
      text,
      language_code: ttsLanguageFor(text, hint) as never,
      model: MODELS.tts as never,
      speaker: MODELS.ttsSpeaker as never,
      pace: 1.05,
      enable_preprocessing: true,
      enable_cached_responses: true,
      output_audio_codec: "mp3" as never,
    });
    return new Response(res.stream(), {
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": FIXED.has(params.get("text") ?? "") ? "public, max-age=86400, s-maxage=31536000, immutable" : "no-store" },
    });
  } catch (err) {
    console.error("TTS error", err);
    return new Response("Text-to-speech failed", { status: 502 });
  }
}
