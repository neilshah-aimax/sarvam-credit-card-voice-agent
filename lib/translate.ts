// Translating call transcripts for QA review, into any language Sarvam supports, whatever the call's language.

export const TRANSLATE_LANGS: { code: string; label: string }[] = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "Hindi" },
  { code: "bn-IN", label: "Bengali" },
  { code: "gu-IN", label: "Gujarati" },
  { code: "kn-IN", label: "Kannada" },
  { code: "ml-IN", label: "Malayalam" },
  { code: "mr-IN", label: "Marathi" },
  { code: "od-IN", label: "Odia" },
  { code: "pa-IN", label: "Punjabi" },
  { code: "ta-IN", label: "Tamil" },
  { code: "te-IN", label: "Telugu" },
  { code: "as-IN", label: "Assamese" },
  { code: "brx-IN", label: "Bodo" },
  { code: "doi-IN", label: "Dogri" },
  { code: "kok-IN", label: "Konkani" },
  { code: "ks-IN", label: "Kashmiri" },
  { code: "mai-IN", label: "Maithili" },
  { code: "mni-IN", label: "Manipuri" },
  { code: "ne-IN", label: "Nepali" },
  { code: "sa-IN", label: "Sanskrit" },
  { code: "sat-IN", label: "Santali" },
  { code: "sd-IN", label: "Sindhi" },
  { code: "ur-IN", label: "Urdu" },
];

// Mayura handles these with automatic language detection (good for code-mixed turns); the rest need
// Sarvam-Translate with an explicit source language.
export const MAYURA = new Set(["en-IN", "hi-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"]);

/** The language a turn is written in, from its script (Marathi and Hindi share a script: use the call's language). */
export function sourceOf(text: string, callLang: string) {
  if (/[઀-૿]/.test(text)) return "gu-IN";
  if (/[ऀ-ॿ]/.test(text)) return callLang === "mr-IN" ? "mr-IN" : "hi-IN";
  return "en-IN";
}

/** Split long text at sentence ends so each piece stays under the model's limit. */
export function chunks(text: string, max: number) {
  if (text.length <= max) return [text];
  const out: string[] = [];
  let cur = "";
  for (const s of text.split(/(?<=[.?!।])\s+/)) {
    if ((cur + " " + s).length > max && cur) {
      out.push(cur);
      cur = s;
    } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) out.push(cur);
  return out.flatMap((c) => (c.length > max ? c.match(new RegExp(`[\\s\\S]{1,${max}}`, "g")) ?? [] : [c]));
}
