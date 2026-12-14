/** Split a reply into speakable chunks so the first sentence can play while the rest is synthesised. */
export function splitForSpeech(text: string, maxLen = 220): string[] {
  const parts = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?।])\s+/)
    .filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  for (const p of parts) {
    if (!cur) cur = p;
    else if ((cur + " " + p).length <= maxLen && cur.length < 60) cur += " " + p; // merge very short sentences
    else {
      chunks.push(cur);
      cur = p;
    }
  }
  if (cur) chunks.push(cur);
  // Keep the FIRST chunk short so the voice starts quickly: split a long opening
  // sentence at its first comma.
  if (chunks.length && chunks[0].length > 90) {
    const first = chunks[0];
    const cut = first.search(/[,\u0964;:]\s/);
    if (cut > 15 && cut < first.length - 15) chunks.splice(0, 1, first.slice(0, cut + 1).trim(), first.slice(cut + 1).trim());
  }
  // hard-wrap anything still too long
  return chunks.flatMap((c) => {
    if (c.length <= maxLen) return [c];
    const out: string[] = [];
    let rest = c;
    while (rest.length > maxLen) {
      const cut = rest.lastIndexOf(",", maxLen) > 40 ? rest.lastIndexOf(",", maxLen) + 1 : rest.lastIndexOf(" ", maxLen);
      out.push(rest.slice(0, cut > 0 ? cut : maxLen).trim());
      rest = rest.slice(cut > 0 ? cut : maxLen).trim();
    }
    if (rest) out.push(rest);
    return out;
  });
}

// ── Last checks on what Riya is about to say (code, not instructions) ──

const ENDING: Record<string, (d: string) => string> = {
  "en-IN": (d) => `the number ending ${d}`,
  "hi-IN": (d) => `आखिरी अंक ${d} वाले नंबर`,
  "mr-IN": (d) => `शेवटचे अंक ${d} असलेल्या नंबर`,
  "gu-IN": (d) => `છેલ્લા અંક ${d} વાળા નંબર`,
};
const NAME_ASK = /(may i (know|have) your (good )?name|what is your name|what's your name|your name,? please|आपका (शुभ )?नाम (क्या|जान)|आपका नाम बता|तुमचे नाव (काय|सांग)|आपले नाव|आपलं नाव|तुमचं नाव|तुमचे नाव|नाव सांगाल|આપનું નામ (શું|જણાવ)|તમારું નામ)/i;

/** Mask any Indian mobile number (never spoken in full), drop a "ji" left without a name, and drop a
 *  repeated request for the customer's name (the opening already asked once). */
export function polishReply(reply: string, lang: string, opts: { dropNameAsk: boolean }) {
  // Gurmukhi copied from a Punjabi-speaking customer's words: write it in Devanagari so the voice can say it.
  reply = gurmukhiToDevanagari(reply);
  let out = reply.replace(/(?<![\d₹])(?:\+?91[\s-]?)?([6-9]\d{4})[\s-]?(\d{5})(?!\d)/g, (_m, a: string, b: string) => (ENDING[lang] ?? ENDING["en-IN"])(`${a}${b}`.slice(-4)));
  out = out.replace(/(\b[a-z][a-z']*),?\s+ji(?=\s*[.,!?]|$)/g, "$1");
  if (opts.dropNameAsk && NAME_ASK.test(out)) {
    const parts = out.split(/(?<=[.!?।])\s+/);
    const kept = parts.filter((p) => !NAME_ASK.test(p));
    if (kept.length && kept.join(" ").trim().length > 15) out = kept.join(" ");
  }
  return out.trim();
}

/** The reply is nothing but a request for the customer's name. */
export function onlyAsksName(reply: string) {
  const parts = reply.split(/(?<=[.!?।])\s+/).filter((p) => p.trim());
  return parts.some((p) => NAME_ASK.test(p)) && parts.every((p) => NAME_ASK.test(p) || p.trim().length < 25);
}

/** Gurmukhi and Devanagari share the ISCII layout, so most letters map by a fixed offset. */
export function gurmukhiToDevanagari(text: string) {
  if (!/[\u0A00-\u0A7F]/.test(text)) return text;
  return text.replace(/[\u0A00-\u0A7F]/g, (ch) => {
    const c = ch.charCodeAt(0);
    if (c === 0x0a70) return "\u0902"; // tippi → anusvara
    if (c === 0x0a71) return ""; // addak (doubles the next consonant): dropped
    if (c === 0x0a72) return "\u0907";
    if (c === 0x0a73) return "\u0909";
    if (c === 0x0a75) return "";
    return String.fromCharCode(c - 0x100);
  });
}

// The customer is signing off: short, no question, a goodbye or thanks in any of the languages callers use.
const GOODBYE_WORDS = /\b(bye|goodbye|good night|that'?s all|nothing else|see you|take care)\b|^\s*(ok(ay)?,? )?thank(s| you)( so much)?[.! ]*$|धन्यवाद|शुक्रिया|अलविदा|रब राखा|फिर मिलते|बस इतना|बस,? (धन्यवाद|ठीक)|ਰੱਬ ਰਾਖਾ|ਮਿਹਰਬਾਨੀ|ਫਿਰ ਮਿਲਾਂਗੇ|आभार|बरं,? (धन्यवाद|ठीक)|આભાર|આવજો|ধন্যবাদ|আসি|ভালো থাকবেন|টাটা/i;
export function isGoodbye(text: string) {
  const t = text.trim();
  return t.length <= 90 && !/[?？]/.test(t) && GOODBYE_WORDS.test(t) && !/(apply|link|send|भेज|card के लिए|but|लेकिन|পাঠান|আবেদন)/i.test(t);
}



// ---------- Age: under 18 ----------
// Credit cards (secured ones included) are legal contracts, so only people aged 18 and over can hold one
// (Indian Majority Act, 1875). These spot a customer who says they are under 18, by age or by birth year.
export const UNDER_18 = /\b(i'?m|i am|age|aged)\s*(1[0-7])\b|\b(1[0-7])\s*(years?|yrs?)\s*old\b|(मैं|मेरी उम्र|उम्र)\s*(1[0-7])\s*(साल|वर्ष)|\b(1[0-7])\s*(साल|वर्ष|saal|sal|varsh)\s*(का|की|आहे|નો|ની|ka|ki|ke|hai|hoon|hu)?\b|আমার বয়স\s*(১[০-৭]|1[0-7])|(১[০-৭]|1[0-7])\s*বছর|\b(sixteen|seventeen|fifteen|fourteen|thirteen)\b|\bminor\b|नाबालिग|सोलह|सत्रह|पंद्रह|\b(solah|satrah|pandrah)\b|(10th|11th|12th|tenth|eleventh|twelfth)\s*(class|std|standard|grade)|class\s*(10|11|12)\b|(दसवीं|ग्यारहवीं|बारहवीं)/i;

const BIRTH = /(born|birthday|birth ?day|date of birth|\bdob\b|janm|janam|paida|जन्म|पैदा|जन्मलो|जन्मले|জন্ম|જન્મ|ਜਨਮ)/i;

/** The age a customer's birth year implies (at most; a birthday later this year makes them a year younger). */
export function ageFromBirthYear(text: string, now = new Date()): number | undefined {
  if (!BIRTH.test(text)) return undefined;
  const years = [...text.matchAll(/\b(19[3-9]\d|20[0-2]\d)\b/g)].map((m) => Number(m[1]));
  if (!years.length) return undefined;
  const y = years[years.length - 1];
  const age = now.getFullYear() - y;
  return age >= 0 && age < 100 ? age : undefined;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** True when what the customer said shows they are under 18, by stated age or by birth year (and month). */
export function minorSaid(text: string, now = new Date()): boolean {
  if (UNDER_18.test(text)) return true;
  const age = ageFromBirthYear(text, now);
  if (age === undefined) return false;
  if (age < 18) return true;
  if (age > 18) return false;
  // Born 18 years ago: still 17 if the birthday month is later this year.
  const m = MONTHS.findIndex((x) => new RegExp(`\\b${x}`, "i").test(text));
  return m > now.getMonth();
}
