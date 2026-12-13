// Opening and closing lines, by language and time of day.
import { BANK_NAME } from "./knowledge.ts";

export type LangCode = "en-IN" | "hi-IN" | "mr-IN" | "gu-IN";

export const CONTACT = {
  phone: "1800-000-1234",
  phoneSpoken: { "en-IN": "1800 000 1234", "hi-IN": "1800 000 1234", "mr-IN": "1800 000 1234", "gu-IN": "1800 000 1234" },
  hours: "Monday to Saturday, 8 AM to 8 PM",
  email: "care@aakashbank.example",
};

type Part = "morning" | "afternoon" | "evening";

export function partOfDay(hour: number): Part {
  if (hour >= 4 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  return "evening";
}

const SALUTE: Record<LangCode, Record<Part, string>> = {
  "en-IN": { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" },
  "hi-IN": { morning: "सुप्रभात", afternoon: "नमस्कार", evening: "शुभ संध्या" },
  "mr-IN": { morning: "सुप्रभात", afternoon: "शुभ दुपार", evening: "शुभ संध्याकाळ" },
  "gu-IN": { morning: "સુપ્રભાત", afternoon: "શુભ બપોર", evening: "શુભ સાંજ" },
};

/** Opening line: time-of-day greeting, explicit AI disclosure, recording notice, then ask the customer's name. */
export function openingLine(lang: LangCode, hour: number, knownName?: string): string {
  const s = SALUTE[lang][partOfDay(hour)];
  const nameAsk: Record<LangCode, string> = knownName
    ? {
        "en-IN": `Am I speaking with ${knownName}?`,
        "hi-IN": `क्या मेरी बात ${knownName} जी से हो रही है?`,
        "mr-IN": `मी ${knownName} यांच्याशी बोलत आहे का?`,
        "gu-IN": `શું હું ${knownName} સાથે વાત કરી રહી છું?`,
      }
    : {
        "en-IN": "May I know your name, please?",
        "hi-IN": "क्या मैं आपका नाम जान सकती हूँ?",
        "mr-IN": "कृपया आपलं नाव सांगाल का?",
        "gu-IN": "કૃપા કરીને આપનું નામ જણાવશો?",
      };
  const body: Record<LangCode, string> = {
    "en-IN": `${s}, and thank you for calling ${BANK_NAME}. I'm Riya, an AI-powered virtual assistant, not a human. This call is recorded and transcribed for quality and compliance, and you can ask for a human specialist at any time. I can help you choose the right credit card. `,
    "hi-IN": `${s}, ${BANK_NAME} में call करने के लिए धन्यवाद। मैं रिया हूँ, एक AI आधारित virtual assistant, कोई इंसान नहीं। यह call quality और compliance के लिए record और transcribe की जा रही है, और आप कभी भी किसी human specialist से बात करने के लिए कह सकते हैं। मैं आपको सही credit card चुनने में मदद कर सकती हूँ। `,
    "mr-IN": `${s}, ${BANK_NAME} ला call केल्याबद्दल धन्यवाद. मी रिया, एक AI आधारित virtual assistant आहे, माणूस नाही. हा call quality आणि compliance साठी record आणि transcribe केला जात आहे, आणि तुम्ही कधीही human specialist शी बोलण्याची विनंती करू शकता. योग्य credit card निवडायला मी तुम्हाला मदत करू शकते. `,
    "gu-IN": `${s}, ${BANK_NAME} માં call કરવા બદલ આભાર. હું રિયા છું, એક AI આધારિત virtual assistant, કોઈ માણસ નહીં. આ call quality અને compliance માટે record અને transcribe થઈ રહ્યો છે, અને આપ ગમે ત્યારે human specialist સાથે વાત કરવાનું કહી શકો છો. યોગ્ય credit card પસંદ કરવામાં હું આપની મદદ કરી શકું છું. `,
  };
  return body[lang] + nameAsk[lang];
}

/** Opening for a callback the customer booked: same disclosures, plus the reason for the call. */
export function callbackOpeningLine(lang: LangCode, hour: number, name: string | undefined, topic: string): string {
  const s = SALUTE[lang][partOfDay(hour)];
  const n = name ? ` ${name}` : "";
  const lines: Record<LangCode, string> = {
    "en-IN": `${s}${n}, this is Riya from ${BANK_NAME}, an AI-powered virtual assistant, not a human. This is the callback you booked about ${topic}. This call is recorded and transcribed for quality and compliance, and you can ask for a human specialist at any time. Is this a good time to continue?`,
    "hi-IN": `${s}${n}${name ? " जी" : ""}, मैं ${BANK_NAME} से रिया बोल रही हूँ, एक AI आधारित virtual assistant, कोई इंसान नहीं। यह ${topic} के बारे में आपका बुक किया हुआ callback है। यह call quality और compliance के लिए record और transcribe की जा रही है, और आप कभी भी human specialist से बात करने के लिए कह सकते हैं। क्या अभी बात करना ठीक रहेगा?`,
    "mr-IN": `${s}${n}, मी ${BANK_NAME} मधून रिया बोलत आहे, एक AI आधारित virtual assistant, माणूस नाही. ${topic} बद्दल तुम्ही बुक केलेला हा callback आहे. हा call quality आणि compliance साठी record आणि transcribe केला जात आहे, आणि तुम्ही कधीही human specialist शी बोलू शकता. आत्ता बोलणं सोयीचं आहे का?`,
    "gu-IN": `${s}${n}, હું ${BANK_NAME} તરફથી રિયા બોલું છું, એક AI આધારિત virtual assistant, કોઈ માણસ નહીં. ${topic} વિશે આપે બુક કરેલો આ callback છે. આ call quality અને compliance માટે record અને transcribe થઈ રહ્યો છે, અને આપ ગમે ત્યારે human specialist સાથે વાત કરી શકો છો. શું અત્યારે વાત કરવી અનુકૂળ છે?`,
  };
  return lines[lang];
}

/** An outbound call the customer answered: introduce, disclose, then confirm who picked up before anything else. */
export function outboundOpeningLine(lang: LangCode, hour: number, name: string | undefined): string {
  const s = SALUTE[lang][partOfDay(hour)];
  const lines: Record<LangCode, string> = {
    "en-IN": `${s}, this is Riya calling from ${BANK_NAME}, an AI-powered virtual assistant, not a human. This call is recorded and transcribed for quality and compliance, and you can ask for a human specialist at any time.${name ? ` Am I speaking with ${name}?` : " May I know who I am speaking with?"}`,
    "hi-IN": `${s}, मैं ${BANK_NAME} से रिया बोल रही हूँ, एक AI आधारित virtual assistant, कोई इंसान नहीं। यह call quality और compliance के लिए record और transcribe की जा रही है, और आप कभी भी human specialist से बात करने के लिए कह सकते हैं।${name ? ` क्या मेरी बात ${name} जी से हो रही है?` : " क्या मैं जान सकती हूँ कि मेरी बात किससे हो रही है?"}`,
    "mr-IN": `${s}, मी ${BANK_NAME} मधून रिया बोलत आहे, एक AI आधारित virtual assistant, माणूस नाही. हा call quality आणि compliance साठी record आणि transcribe केला जात आहे, आणि तुम्ही कधीही human specialist शी बोलू शकता.${name ? ` मी ${name} यांच्याशी बोलत आहे का?` : " मी कोणाशी बोलत आहे हे कळेल का?"}`,
    "gu-IN": `${s}, હું ${BANK_NAME} તરફથી રિયા બોલું છું, એક AI આધારિત virtual assistant, કોઈ માણસ નહીં. આ call quality અને compliance માટે record અને transcribe થઈ રહ્યો છે, અને આપ ગમે ત્યારે human specialist સાથે વાત કરી શકો છો.${name ? ` શું મારી વાત ${name} સાથે થઈ રહી છે?` : " શું હું જાણી શકું કે મારી વાત કોની સાથે થઈ રહી છે?"}`,
  };
  return lines[lang];
}

/** Closing guidance given to the model so its final turn always thanks the customer and shares contact details. */
export function closingGuidance(): string {
  return `When the conversation is ending (customer is done, declined, or a next step is agreed), say a warm, professional closing in the customer's language: summarise the next step in one sentence, share that they can reach ${BANK_NAME} customer care on ${CONTACT.phone} (${CONTACT.hours}) or email ${CONTACT.email}, thank them by name, and wish them a good day. Then call end_call.`;
}
