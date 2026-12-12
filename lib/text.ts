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
