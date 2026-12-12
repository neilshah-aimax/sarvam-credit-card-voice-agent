// Thin wrappers over Sarvam AI's APIs. All calls run on the server, so the API
// key is never exposed to the browser.

import { SarvamAIClient } from "sarvamai";

export function sarvam() {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error("SARVAM_API_KEY is not set");
  // SARVAM_BASE_URL is only for local testing against a mock server.
  const baseUrl = process.env.SARVAM_BASE_URL;
  return new SarvamAIClient({ apiSubscriptionKey: key, ...(baseUrl ? { baseUrl } : {}) });
}

// Models used (override with env vars if Sarvam renames anything)
export const MODELS = {
  stt: process.env.SARVAM_STT_MODEL ?? "saaras:v4",
  llm: process.env.SARVAM_LLM_MODEL ?? "sarvam-105b-conversations",
  llmFallback: process.env.SARVAM_LLM_FALLBACK_MODEL ?? "sarvam-105b",
  tts: process.env.SARVAM_TTS_MODEL ?? "bulbul:v3",
  ttsSpeaker: process.env.SARVAM_TTS_SPEAKER ?? "priya",
};

export { ttsLanguageFor, languageOfText } from "./lang.ts";

/** Remove anything that shouldn't be spoken (reasoning tags, markdown). */
export function cleanForSpeech(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/[*_#`>]+/g, "")
    .replace(/\[(.*?)\]\((.*?)\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
