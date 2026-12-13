// Short lines Riya says so the customer never sits in silence:
// - thinking: when her reply is slow to start (spoken after a short delay, then the real reply follows)
// - repeat:   when the microphone caught sound but no clear words (too quiet, noisy, or cut off)
// - still:    when the customer has said nothing for a while after Riya asked something
// - trouble:  when something failed on our side
// Each line is at least three words, so the echo filter can recognise it if the microphone picks it up.

export type FillerKind = "thinking" | "repeat" | "quiet" | "still" | "trouble";

export const FILLERS: Record<string, Record<FillerKind, string[]>> = {
  "en-IN": {
    thinking: ["One moment, let me check that.", "Sure, just a second please.", "Okay, let me look into that."],
    repeat: ["Sorry, I didn't catch that clearly. Could you say it again?"],
    quiet: ["Sorry, your voice is a little faint. Could you say that again, a bit closer to the microphone?"],
    still: ["Are you still there? Take your time. You can also type your question below."],
    trouble: ["Sorry, I had a small problem on my side. Could you please say that again?"],
  },
  "hi-IN": {
    thinking: ["एक सेकंड, मैं देख लेती हूँ।", "जी, बस एक पल दीजिए।", "ठीक है, मैं check कर लेती हूँ।"],
    repeat: ["माफ़ कीजिए, मैं ठीक से सुन नहीं पाई। क्या आप दोबारा बता सकते हैं?"],
    quiet: ["माफ़ कीजिए, आपकी आवाज़ थोड़ी धीमी आ रही है। क्या आप microphone के पास आकर दोबारा बोल सकते हैं?"],
    still: ["क्या आप अभी भी line पर हैं? कोई जल्दी नहीं है, आप नीचे type भी कर सकते हैं।"],
    trouble: ["माफ़ कीजिए, मेरी तरफ़ से थोड़ी दिक्कत हुई। क्या आप दोबारा बता सकते हैं?"],
  },
  "mr-IN": {
    thinking: ["एक सेकंद, मी बघते.", "हो, एक क्षण थांबा.", "ठीक आहे, मी तपासून सांगते."],
    repeat: ["माफ करा, मला नीट ऐकू आलं नाही. कृपया पुन्हा सांगाल का?"],
    quiet: ["माफ करा, तुमचा आवाज थोडा हळू येतोय. microphone जवळ येऊन पुन्हा सांगाल का?"],
    still: ["तुम्ही अजून line वर आहात का? घाई नाही, तुम्ही खाली type पण करू शकता."],
    trouble: ["माफ करा, माझ्याकडून थोडी अडचण आली. कृपया पुन्हा सांगाल का?"],
  },
  "gu-IN": {
    thinking: ["એક સેકન્ડ, હું જોઈ લઉં.", "હા, બસ એક પળ આપો.", "સારું, હું ચેક કરી લઉં."],
    repeat: ["માફ કરશો, મને બરાબર સંભળાયું નહીં. કૃપા કરીને ફરીથી કહેશો?"],
    quiet: ["માફ કરશો, તમારો અવાજ થોડો ધીમો આવે છે. microphone પાસે આવીને ફરીથી કહેશો?"],
    still: ["શું તમે હજુ line પર છો? કોઈ ઉતાવળ નથી, તમે નીચે type પણ કરી શકો છો."],
    trouble: ["માફ કરશો, મારી બાજુથી થોડી તકલીફ થઈ. કૃપા કરીને ફરીથી કહેશો?"],
  },
};

export function fillerLines(lang: string) {
  return FILLERS[lang] ?? FILLERS["en-IN"];
}

/** All filler lines in one string, so the echo filter can ignore them if the mic picks them up. */
export const ALL_FILLER_TEXT = Object.values(FILLERS)
  .flatMap((l) => Object.values(l).flat())
  .join(" ");

/** Loudness of an utterance (root mean square of the samples, 0 to 1). */
export function rms(audio: Float32Array) {
  let s = 0;
  for (let i = 0; i < audio.length; i++) s += audio[i] * audio[i];
  return Math.sqrt(s / Math.max(1, audio.length));
}

// Timings, in milliseconds.
export const FILLER_AFTER_MS = 1800; // say "one moment" if Riya hasn't started speaking by then
export const STILL_THERE_MS = 12000; // gentle check-in after this much silence following Riya's question
export const QUIET_RMS = 0.012; // below this the utterance is treated as too faint
