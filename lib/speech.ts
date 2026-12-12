// Turns Riya's written reply into text that the voice reads correctly:
// - amounts become words in the Indian system ("1,50,000" -> "one lakh fifty thousand rupees"),
//   so no comma can split a number and no digit string is read letter by letter;
// - phone numbers, PIN codes and reference numbers are read digit by digit, in groups;
// - only known abbreviations are spelled out letter by letter (GST -> "G S T");
//   ordinary words, PAN, PIN, CIBIL and brand names are left alone.
// Runs in the browser and on the server, with no dependencies.

import { ttsLanguageFor } from "./lang.ts";

type L = "en" | "hi" | "mr" | "gu";

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} hundred`);
  if (r) parts.push(r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? " " + ONES[r % 10] : ""}`);
  return parts.join(" ");
}

/** 150000 -> "one lakh fifty thousand" (Indian numbering). */
export function indianWords(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (n === 0) return "zero";
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor((n % 1e7) / 1e5);
  const thousand = Math.floor((n % 1e5) / 1e3);
  const rest = Math.floor(n % 1e3);
  const out: string[] = [];
  if (crore) out.push(`${crore < 1000 ? below1000(crore) : indianWords(crore)} crore`);
  if (lakh) out.push(`${below1000(lakh)} lakh`);
  if (thousand) out.push(`${below1000(thousand)} thousand`);
  if (rest) out.push(below1000(rest));
  return out.join(" ");
}

const SCALE: Record<Exclude<L, "en">, { crore: string; lakh: string; thousand: string; rupees: string; percent: string; by: string }> = {
  hi: { crore: "करोड़", lakh: "लाख", thousand: "हज़ार", rupees: "रुपये", percent: "प्रतिशत", by: "बाय" },
  mr: { crore: "कोटी", lakh: "लाख", thousand: "हजार", rupees: "रुपये", percent: "टक्के", by: "बाय" },
  gu: { crore: "કરોડ", lakh: "લાખ", thousand: "હજાર", rupees: "રૂપિયા", percent: "ટકા", by: "બાય" },
};

/** 150000 -> "1 लाख 50 हज़ार": small parts stay as digits, which the voice reads well in each language. */
function indicAmount(n: number, l: Exclude<L, "en">): string {
  const s = SCALE[l];
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor((n % 1e7) / 1e5);
  const thousand = Math.floor((n % 1e5) / 1e3);
  const rest = Math.round(n % 1e3);
  const out: string[] = [];
  if (crore) out.push(`${crore} ${s.crore}`);
  if (lakh) out.push(`${lakh} ${s.lakh}`);
  if (thousand) out.push(`${thousand} ${s.thousand}`);
  if (rest || !out.length) out.push(String(rest));
  return out.join(" ");
}

function amount(raw: string, l: L, unit?: string): string {
  let n = Number(raw.replace(/,/g, ""));
  const u = (unit ?? "").toLowerCase();
  if (u === "lakh" || u === "lakhs" || u === "l") n *= 1e5;
  else if (u === "crore" || u === "crores" || u === "cr") n *= 1e7;
  else if (u === "k" || u === "thousand") n *= 1e3;
  if (!Number.isFinite(n)) return raw;
  const whole = Math.floor(n);
  const paise = Math.round((n - whole) * 100);
  if (l === "en") return indianWords(whole) + (paise ? ` point ${String(paise).split("").map((d) => ONES[+d] || "zero").join(" ")}` : "");
  return indicAmount(whole, l) + (paise ? `.${paise}` : "");
}

const spellDigits = (d: string) => d.replace(/\D/g, "").split("").join(" ");

// Abbreviations that are spoken letter by letter. Anything not listed is left as a word.
const SPELL = ["GST", "EMI", "EMIs", "UPI", "OTP", "OTPs", "CVV", "ATM", "ATMs", "KYC", "SMS", "ITR", "FD", "FDs", "NRI", "NRO", "MITC", "RBI", "AI", "ID", "DND", "NEFT", "IMPS", "RTGS", "HDFC", "SBI", "ICICI", "IVR", "EOD", "ETA", "QR", "NFC", "TDS", "APR"];
const SPELL_RE = new RegExp(`\\b(${SPELL.join("|")})\\b`, "g");
const spell = (w: string) => (w.endsWith("s") && w !== "SMS" ? `${w.slice(0, -1).split("").join(" ")}s` : w.split("").join(" "));

function langOf(text: string, hint?: string): L {
  const code = ttsLanguageFor(text, hint);
  return code === "hi-IN" ? "hi" : code === "mr-IN" ? "mr" : code === "gu-IN" ? "gu" : "en";
}

export function toSpeech(text: string, hint?: string): string {
  const l = langOf(text, hint);
  const rupees = l === "en" ? "rupees" : SCALE[l].rupees;
  let t = text;

  // Emails and links: read naturally.
  t = t.replace(/\b([\w.+-]+)@([\w-]+)\.([\w.]+)\b/g, (_, u, d, tld) => `${u} at ${d} dot ${String(tld).replace(/\./g, " dot ")}`);
  t = t.replace(/https?:\/\/\S+/g, l === "en" ? "the link" : "link");

  // Reference numbers like APP-YF4RENDA: letter by letter, in two groups.
  t = t.replace(/\b(APP|PAY|CALL|CUS|CB)-([A-Z0-9]{4,12})\b/g, (_, p, id) => `${p.split("").join(" ")}, ${id.split("").join(" ")}`);

  // Toll-free and mobile numbers: digit by digit, in the groups people say them in.
  t = t.replace(/\b1800[\s-]?(\d{3})[\s-]?(\d{4})\b/g, (_, a, b) => `1 8 0 0, ${spellDigits(a)}, ${spellDigits(b)}`);
  t = t.replace(/(\+91[\s-]?)?\b([6-9]\d{4})[\s-]?(\d{5})\b/g, (_, _cc, a, b) => `${spellDigits(a)}, ${spellDigits(b)}`);
  t = t.replace(/\b\d{2}[•*xX]{3,6}(\d{3})\b/g, (_, last) => (l === "en" ? `ending in ${spellDigits(last)}` : `${spellDigits(last)}`));

  // PIN codes: six digits after "PIN code" / "pincode" / "पिन कोड" / "પિન કોડ".
  t = t.replace(/((?:pin\s?code|pincode|PIN|पिन\s?कोड|पिनकोड|પિન\s?કોડ)\s*(?:is|of|:|-|है|आहे|છે)?\s*)([1-9]\d{2})\s?(\d{3})\b/gi, (_, lead, a, b) => `${lead}${spellDigits(a + b)}`);

  // Amounts with a currency marker, before or after: "Rs 2,500", "₹1.5 lakh", "2,500 rupees".
  t = t.replace(/(?:₹|\bRs\.?|\bINR)\s?(\d[\d,]*(?:\.\d+)?)(?:\s?(lakhs?|crores?|cr|k|thousand)\b)?/gi, (_, num, unit) => `${amount(num, l, unit)} ${rupees}`);
  t = t.replace(/\b(\d[\d,]*(?:\.\d+)?)\s?(lakhs?|crores?)\b/gi, (_, num, unit) => amount(num, l, unit));

  // Other large numbers (with Indian commas or 4+ digits): words, so they are never read digit by digit.
  t = t.replace(/\b\d{1,3}(?:,\d{2})*,\d{3}\b|\b\d{4,9}\b/g, (m) => {
    const n = Number(m.replace(/,/g, ""));
    if (n >= 1900 && n <= 2100 && !m.includes(",")) return m; // looks like a year
    return amount(m, l);
  });

  // Symbols.
  t = t.replace(/(\d)\s?x\s?7\b/gi, `$1 ${l === "en" ? "by" : SCALE[l].by} 7`);
  t = t.replace(/(\d)\s?%/g, `$1 ${l === "en" ? "percent" : SCALE[l].percent}`);
  t = t.replace(/\s&\s/g, l === "en" ? " and " : " & ");

  // Abbreviations, letter by letter.
  t = t.replace(SPELL_RE, (w) => spell(w));
  return t.replace(/\s{2,}/g, " ").trim();
}
