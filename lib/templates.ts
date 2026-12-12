// SMS and email text, in the customer's preferred language (the one they chose when the call started,
// or switched to on request). In production each of these would be a TRAI DLT-registered template.
// {link} is replaced with a tracked short link; {stop} with the opt-out link.

export type MsgLang = "en-IN" | "hi-IN" | "mr-IN" | "gu-IN";
type Vars = Record<string, string | number | undefined>;

const T: Record<string, Record<MsgLang, string>> = {
  application_link: {
    "en-IN": "Aakash Bank: Dear {name}, your {card} application is pre-filled from our call. Complete it securely here: {link} . PAN/Aadhaar are verified only on this secure page.",
    "hi-IN": "Aakash Bank: प्रिय {name}, आपका {card} आवेदन हमारी call की जानकारी से पहले से भरा है। इसे यहाँ सुरक्षित रूप से पूरा करें: {link} . PAN/Aadhaar की जाँच केवल इसी सुरक्षित पेज पर होती है।",
    "mr-IN": "Aakash Bank: प्रिय {name}, तुमचा {card} अर्ज आपल्या call मधील माहितीने आधीच भरलेला आहे. तो येथे सुरक्षितपणे पूर्ण करा: {link} . PAN/Aadhaar ची पडताळणी फक्त या सुरक्षित पेजवर होते.",
    "gu-IN": "Aakash Bank: પ્રિય {name}, આપની {card} અરજી આપણા call ની માહિતીથી પહેલેથી ભરેલી છે. તેને અહીં સુરક્ષિત રીતે પૂર્ણ કરો: {link} . PAN/Aadhaar ની ચકાસણી ફક્ત આ સુરક્ષિત પેજ પર થાય છે.",
  },
  application_submitted: {
    "en-IN": "Aakash Bank: Dear {name}, your {card} application {id} was submitted on your call with Riya. Please complete identity verification (DigiLocker) and read the key terms here: {link} . Approval is subject to the bank's checks.",
    "hi-IN": "Aakash Bank: प्रिय {name}, आपका {card} आवेदन {id} Riya के साथ call पर जमा हो गया है। कृपया पहचान सत्यापन (DigiLocker) पूरा करें और मुख्य शर्तें यहाँ पढ़ें: {link} . मंज़ूरी बैंक की जाँच पर निर्भर है।",
    "mr-IN": "Aakash Bank: प्रिय {name}, तुमचा {card} अर्ज {id} Riya सोबतच्या call वर सादर झाला आहे. कृपया ओळख पडताळणी (DigiLocker) पूर्ण करा आणि मुख्य अटी येथे वाचा: {link} . मंजुरी बँकेच्या तपासणीवर अवलंबून आहे.",
    "gu-IN": "Aakash Bank: પ્રિય {name}, આપની {card} અરજી {id} Riya સાથેના call પર જમા થઈ ગઈ છે. કૃપા કરીને ઓળખ ચકાસણી (DigiLocker) પૂર્ણ કરો અને મુખ્ય શરતો અહીં વાંચો: {link} . મંજૂરી બેંકની તપાસ પર આધારિત છે.",
  },
  payment_link: {
    "en-IN": "Aakash Bank: Dear {name}, here is your secure link to pay {amount} ({purpose}): {link} . The link is valid for 7 days. We never ask for your OTP, CVV or PIN.",
    "hi-IN": "Aakash Bank: प्रिय {name}, {amount} ({purpose}) भुगतान के लिए आपका सुरक्षित लिंक: {link} . लिंक 7 दिन तक मान्य है। हम कभी आपका OTP, CVV या PIN नहीं माँगते।",
    "mr-IN": "Aakash Bank: प्रिय {name}, {amount} ({purpose}) भरण्यासाठी तुमची सुरक्षित लिंक: {link} . लिंक 7 दिवस वैध आहे. आम्ही कधीही तुमचा OTP, CVV किंवा PIN विचारत नाही.",
    "gu-IN": "Aakash Bank: પ્રિય {name}, {amount} ({purpose}) ચૂકવવા માટે આપની સુરક્ષિત લિંક: {link} . લિંક 7 દિવસ માન્ય છે. અમે ક્યારેય આપનો OTP, CVV કે PIN માંગતા નથી.",
  },
  card_info: {
    "en-IN": "Aakash Bank: {card} - {tagline}. Joining fee {jf} + GST, annual fee {af} + GST ({waiver}). Key facts: {link}",
    "hi-IN": "Aakash Bank: {card} - {tagline}. Joining fee {jf} + GST, सालाना फीस {af} + GST ({waiver}). मुख्य जानकारी: {link}",
    "mr-IN": "Aakash Bank: {card} - {tagline}. Joining fee {jf} + GST, वार्षिक शुल्क {af} + GST ({waiver}). मुख्य माहिती: {link}",
    "gu-IN": "Aakash Bank: {card} - {tagline}. Joining fee {jf} + GST, વાર્ષિક ફી {af} + GST ({waiver}). મુખ્ય માહિતી: {link}",
  },
  callback_booked: {
    "en-IN": "Aakash Bank: Your callback about {topic} is booked for {when}. We'll message you then.",
    "hi-IN": "Aakash Bank: {topic} के बारे में आपका callback {when} के लिए बुक है। उस समय हम आपको संदेश भेजेंगे।",
    "mr-IN": "Aakash Bank: {topic} बद्दल तुमचा callback {when} साठी बुक झाला आहे. त्या वेळी आम्ही तुम्हाला संदेश पाठवू.",
    "gu-IN": "Aakash Bank: {topic} વિશે આપનો callback {when} માટે બુક છે. તે સમયે અમે આપને સંદેશ મોકલીશું.",
  },
  callback_due: {
    "en-IN": "Aakash Bank: Dear {name}, it's time for your callback about {topic}. Tap to continue with Riya, who has your details ready: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, {topic} के बारे में आपके callback का समय हो गया है। Riya के साथ आगे बात करने के लिए टैप करें: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, {topic} बद्दल तुमच्या callback ची वेळ झाली आहे. Riya सोबत पुढे बोलण्यासाठी टॅप करा: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, {topic} વિશે આપના callback નો સમય થઈ ગયો છે. Riya સાથે આગળ વાત કરવા ટેપ કરો: {link}",
  },
  callback_due_specialist: {
    "en-IN": "Aakash Bank: Dear {name}, this is your requested callback about {topic}. A card specialist will call you shortly. You can also continue with Riya now: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, {topic} के बारे में आपका callback: हमारे card specialist जल्द ही आपको call करेंगे। आप अभी Riya से भी बात कर सकते हैं: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, {topic} बद्दल तुमचा callback: आमचे card specialist लवकरच तुम्हाला call करतील. तुम्ही आत्ता Riya शी देखील बोलू शकता: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, {topic} વિશે આપનો callback: અમારા card specialist ટૂંક સમયમાં આપને call કરશે. આપ હમણાં Riya સાથે પણ વાત કરી શકો છો: {link}",
  },
  // Reminders after the call. Calm, factual, one clear action, no false urgency.
  nudge_app_unopened: {
    "en-IN": "Aakash Bank: Dear {name}, your pre-filled {card} application from our call is waiting. It takes about 5 minutes: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, हमारी call से पहले से भरा आपका {card} आवेदन आपका इंतज़ार कर रहा है। इसमें लगभग 5 मिनट लगते हैं: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, आपल्या call मधून आधीच भरलेला तुमचा {card} अर्ज तयार आहे. यासाठी सुमारे 5 मिनिटे लागतात: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, આપણા call માંથી પહેલેથી ભરેલી આપની {card} અરજી તૈયાર છે. તેમાં લગભગ 5 મિનિટ લાગે છે: {link}",
  },
  nudge_app_incomplete: {
    "en-IN": "Aakash Bank: Dear {name}, you started your {card} application. Your details are saved, so you can pick up where you left off: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, आपने {card} आवेदन शुरू किया था। आपकी जानकारी सुरक्षित है, आप वहीं से आगे बढ़ सकते हैं: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, तुम्ही {card} अर्ज सुरू केला होता. तुमची माहिती जतन आहे, जिथे थांबलात तिथून पुढे सुरू करा: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, આપે {card} અરજી શરૂ કરી હતી. આપની માહિતી સાચવેલી છે, જ્યાંથી અટક્યા ત્યાંથી આગળ વધો: {link}",
  },
  nudge_kyc: {
    "en-IN": "Aakash Bank: Dear {name}, your {card} application {id} needs one last step: identity verification through DigiLocker. Complete it here: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, आपके {card} आवेदन {id} का बस एक कदम बाकी है: DigiLocker से पहचान सत्यापन। यहाँ पूरा करें: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, तुमच्या {card} अर्ज {id} साठी फक्त एक पायरी बाकी आहे: DigiLocker द्वारे ओळख पडताळणी. येथे पूर्ण करा: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, આપની {card} અરજી {id} માટે ફક્ત એક પગલું બાકી છે: DigiLocker દ્વારા ઓળખ ચકાસણી. અહીં પૂર્ણ કરો: {link}",
  },
  nudge_payment: {
    "en-IN": "Aakash Bank: Dear {name}, your payment of {amount} for {purpose} is pending. Pay securely here (valid till {expiry}): {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, {purpose} के लिए आपका {amount} का भुगतान बाकी है। यहाँ सुरक्षित रूप से भुगतान करें ({expiry} तक मान्य): {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, {purpose} साठी तुमचे {amount} चे पेमेंट बाकी आहे. येथे सुरक्षितपणे भरा ({expiry} पर्यंत वैध): {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, {purpose} માટે આપની {amount} ની ચુકવણી બાકી છે. અહીં સુરક્ષિત રીતે ચૂકવો ({expiry} સુધી માન્ય): {link}",
  },
  nudge_final: {
    "en-IN": "Aakash Bank: Dear {name}, this is our last reminder about your {card} application. If you'd like help, continue with Riya here: {help} , or ignore this message. Application: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, आपके {card} आवेदन के बारे में यह हमारा अंतिम reminder है। मदद चाहिए तो Riya से यहाँ बात करें: {help} , या इस संदेश को अनदेखा करें। आवेदन: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, तुमच्या {card} अर्जाबद्दल हा आमचा शेवटचा reminder आहे. मदत हवी असल्यास Riya शी येथे बोला: {help} , किंवा हा संदेश दुर्लक्षित करा. अर्ज: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, આપની {card} અરજી વિશે આ અમારું છેલ્લું reminder છે. મદદ જોઈએ તો Riya સાથે અહીં વાત કરો: {help} , અથવા આ સંદેશ અવગણો. અરજી: {link}",
  },
};

const FOOTER: Record<MsgLang, string> = {
  "en-IN": " Help: 1800-000-1234. Stop reminders: {stop}",
  "hi-IN": " सहायता: 1800-000-1234. Reminders बंद करें: {stop}",
  "mr-IN": " मदत: 1800-000-1234. Reminders बंद करा: {stop}",
  "gu-IN": " મદદ: 1800-000-1234. Reminders બંધ કરો: {stop}",
};

export const asMsgLang = (l?: string): MsgLang => (l === "hi-IN" || l === "mr-IN" || l === "gu-IN" ? l : "en-IN");

/** Message text in the customer's language. {link} and {stop} are filled in when it is sent. */
export function render(kind: keyof typeof T, lang: string | undefined, vars: Vars, withFooter = true): string {
  const l = asMsgLang(lang);
  let text = (T[kind]?.[l] ?? T[kind]["en-IN"]) + (withFooter ? FOOTER[l] : "");
  for (const [k, v] of Object.entries(vars)) if (k !== "link" && k !== "stop") text = text.split(`{${k}}`).join(String(v ?? ""));
  return text;
}
export type TemplateKind = keyof typeof T;
