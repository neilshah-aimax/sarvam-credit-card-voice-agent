// Language helpers shared by the browser and the server (no API calls here).

const SCRIPT_TO_LANG: [RegExp, string][] = [
  [/[ऀ-ॿ]/, "hi-IN"], // Devanagari (Hindi/Marathi rendered as hi-IN voice)
  [/[ঀ-৿]/, "bn-IN"],
  [/[਀-੿]/, "pa-IN"],
  [/[઀-૿]/, "gu-IN"],
  [/[଀-୿]/, "od-IN"],
  [/[஀-௿]/, "ta-IN"],
  [/[ఀ-౿]/, "te-IN"],
  [/[ಀ-೿]/, "kn-IN"],
  [/[ഀ-ൿ]/, "ml-IN"],
];

/** Pick a TTS language from the script of the text the agent will speak. */
export function ttsLanguageFor(text: string, hint?: string): string {
  // Devanagari is shared by Hindi and Marathi, so use the conversation's language to choose.
  if (/[ऀ-ॿ]/.test(text)) return hint === "mr-IN" ? "mr-IN" : "hi-IN";
  for (const [re, lang] of SCRIPT_TO_LANG) if (re.test(text)) return lang;
  return "en-IN";
}

// Common Marathi words that Hindi doesn't use, to tell the two apart in Devanagari text.
const MARATHI_MARKERS = /(^|\s)(आहे|आहेत|आहात|नाही|मला|मी|तुम्ही|तुमच|तुमचा|तुमची|तुमचं|हवं|हवा|हवी|साठी|आणि|काय|कसं|कसा|किती|होय|नको|करू|करा|सांगा|पाहिजे|बोला)(?=[\s.,!?।]|$)/;

export function isMarathi(text: string): boolean {
  return MARATHI_MARKERS.test(text);
}

/** Guess the language of typed text from its script, falling back to the chosen language. */
export function languageOfText(text: string, fallback: string): string {
  if (/[\u0900-\u097F]/.test(text)) return isMarathi(text) || (fallback === "mr-IN" && !/(^|\s)(है|हैं|मुझे|चाहिए|क्या|नहीं)(?=[\s.,!?।]|$)/.test(text)) ? "mr-IN" : "hi-IN";
  for (const [re, lang] of SCRIPT_TO_LANG) if (re.test(text)) return lang;
  return fallback;
}
