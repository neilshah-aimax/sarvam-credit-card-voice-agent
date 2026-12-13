// SMS and email text, in the customer's preferred language (the one they chose when the call started,
// or switched to on request). In production each of these would be a TRAI DLT-registered template.
// {link} is replaced with a tracked short link; {stop} with the opt-out link.

export type MsgLang = "en-IN" | "hi-IN" | "mr-IN" | "gu-IN";
type Vars = Record<string, string | number | undefined>;

const T: Record<string, Record<MsgLang, string>> = {
  // Sent automatically after a call when something required was missed on the call (see lib/remediation.ts).
  closing_contact: {
    "en-IN": "Aakash Bank: Thank you for speaking with Riya today. Customer care: 1800-000-1234 (Mon-Sat, 8 AM-8 PM) or care@aakashbank.example. Not resolved in 7 days? Write to our Principal Nodal Officer at nodal@aakashbank.example. After 30 days you can approach the RBI Ombudsman at cms.rbi.org.in.",
    "hi-IN": "Aakash Bank: आज Riya से बात करने के लिए धन्यवाद। Customer care: 1800-000-1234 (सोम-शनि, सुबह 8 से रात 8) या care@aakashbank.example. 7 दिन में समाधान न हो तो Principal Nodal Officer को nodal@aakashbank.example पर लिखें। 30 दिन बाद आप RBI Ombudsman (cms.rbi.org.in) से संपर्क कर सकते हैं।",
    "mr-IN": "Aakash Bank: आज Riya शी बोलल्याबद्दल धन्यवाद. Customer care: 1800-000-1234 (सोम-शनि, सकाळी 8 ते रात्री 8) किंवा care@aakashbank.example. 7 दिवसांत निराकरण न झाल्यास Principal Nodal Officer ला nodal@aakashbank.example वर लिहा. 30 दिवसांनंतर तुम्ही RBI Ombudsman (cms.rbi.org.in) कडे जाऊ शकता.",
    "gu-IN": "Aakash Bank: આજે Riya સાથે વાત કરવા બદલ આભાર. Customer care: 1800-000-1234 (સોમ-શનિ, સવારે 8 થી રાત્રે 8) અથવા care@aakashbank.example. 7 દિવસમાં ઉકેલ ન આવે તો Principal Nodal Officer ને nodal@aakashbank.example પર લખો. 30 દિવસ પછી આપ RBI Ombudsman (cms.rbi.org.in) નો સંપર્ક કરી શકો છો.",
  },
  fees_after_call: {
    "en-IN": "Aakash Bank: We're sorry, we should have shared the key fees before starting your {card} application. Fees and key terms: {link} Nothing is charged unless your card is approved, and you can cancel the application any time on 1800-000-1234.",
    "hi-IN": "Aakash Bank: माफ़ कीजिए, आपकी {card} application शुरू करने से पहले हमें मुख्य fees बतानी चाहिए थीं। Fees और मुख्य शर्तें: {link} Card approve होने तक कोई charge नहीं लगता, और आप 1800-000-1234 पर कभी भी application रद्द कर सकते हैं।",
    "mr-IN": "Aakash Bank: माफ करा, तुमची {card} application सुरू करण्यापूर्वी आम्ही मुख्य fees सांगायला हव्या होत्या. Fees आणि मुख्य अटी: {link} Card approve होईपर्यंत कोणताही charge लागत नाही, आणि तुम्ही 1800-000-1234 वर कधीही application रद्द करू शकता.",
    "gu-IN": "Aakash Bank: માફ કરશો, આપની {card} application શરૂ કરતાં પહેલાં અમારે મુખ્ય fees જણાવવી જોઈતી હતી. Fees અને મુખ્ય શરતો: {link} Card approve ન થાય ત્યાં સુધી કોઈ charge લાગતો નથી, અને આપ 1800-000-1234 પર ગમે ત્યારે application રદ કરી શકો છો.",
  },
  correction_claim: {
    "en-IN": "Aakash Bank: A correction to your call today: card approval and credit limits are never guaranteed. They depend on the bank's checks. We're sorry for any confusion. Questions: 1800-000-1234.",
    "hi-IN": "Aakash Bank: आज की call के बारे में एक सुधार: card approval और credit limit की कोई guarantee नहीं होती, ये bank की checks पर निर्भर करते हैं। किसी भी confusion के लिए हमें खेद है। सवाल: 1800-000-1234.",
    "mr-IN": "Aakash Bank: आजच्या call बद्दल एक दुरुस्ती: card approval आणि credit limit ची कोणतीही guarantee नसते, ते bank च्या checks वर अवलंबून असतात. गोंधळाबद्दल आम्ही दिलगीर आहोत. प्रश्न: 1800-000-1234.",
    "gu-IN": "Aakash Bank: આજના call અંગે એક સુધારો: card approval અને credit limit ની કોઈ guarantee નથી, તે bank ની checks પર આધાર રાખે છે. કોઈ ગેરસમજ માટે અમે દિલગીર છીએ. પ્રશ્નો: 1800-000-1234.",
  },
  apology_review: {
    "en-IN": "Aakash Bank: We're sorry if part of today's call fell short of our standards. A supervisor is reviewing it and will contact you if anything needs to be put right. To talk to someone now, call 1800-000-1234.",
    "hi-IN": "Aakash Bank: अगर आज की call का कोई हिस्सा हमारे मानकों पर खरा नहीं उतरा, तो हमें खेद है। एक supervisor इसे देख रहे हैं और कुछ ठीक करना हो तो आपसे संपर्क करेंगे। अभी बात करने के लिए 1800-000-1234 पर call करें।",
    "mr-IN": "Aakash Bank: आजच्या call चा काही भाग आमच्या मानकांनुसार नसेल तर आम्ही दिलगीर आहोत. एक supervisor त्याचा आढावा घेत आहेत आणि काही दुरुस्त करायचे असल्यास तुमच्याशी संपर्क साधतील. आत्ता बोलण्यासाठी 1800-000-1234 वर call करा.",
    "gu-IN": "Aakash Bank: જો આજના call નો કોઈ ભાગ અમારા ધોરણો મુજબ ન હોય તો અમે દિલગીર છીએ. એક supervisor તેની સમીક્ષા કરી રહ્યા છે અને કંઈ સુધારવાનું હોય તો આપનો સંપર્ક કરશે. હમણાં વાત કરવા 1800-000-1234 પર call કરો.",
  },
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
  callback_reminder: {
    "en-IN": "Aakash Bank: Dear {name}, a reminder that Riya will call you on {when} about {topic}. To talk now instead, tap: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, याद दिला दें कि Riya आपको {when} को {topic} के बारे में call करेंगी। अभी बात करनी हो तो टैप करें: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, आठवण: Riya तुम्हाला {when} ला {topic} बद्दल call करेल. आत्ताच बोलायचे असल्यास टॅप करा: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, યાદ અપાવીએ કે Riya આપને {when} એ {topic} વિશે call કરશે. હમણાં વાત કરવી હોય તો ટેપ કરો: {link}",
  },
  customer_callback_booked: {
    "en-IN": "Aakash Bank: Noted, you plan to call us on {when} about {topic}. Riya is available 24/7; tap to talk: {link}",
    "hi-IN": "Aakash Bank: नोट कर लिया, आप {when} को {topic} के बारे में हमें call करेंगे। Riya 24/7 उपलब्ध हैं; बात करने के लिए टैप करें: {link}",
    "mr-IN": "Aakash Bank: नोंद केली, तुम्ही {when} ला {topic} बद्दल आम्हाला call कराल. Riya 24/7 उपलब्ध आहे; बोलण्यासाठी टॅप करा: {link}",
    "gu-IN": "Aakash Bank: નોંધ લીધી, આપ {when} એ {topic} વિશે અમને call કરશો. Riya 24/7 ઉપલબ્ધ છે; વાત કરવા ટેપ કરો: {link}",
  },
  customer_callback_reminder: {
    "en-IN": "Aakash Bank: Dear {name}, a reminder that you planned to call us on {when} about {topic}. Riya is available 24/7; tap to talk: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, याद दिला दें कि आपने {when} को {topic} के बारे में call करने की बात कही थी। Riya 24/7 उपलब्ध हैं; टैप करें: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, आठवण: तुम्ही {when} ला {topic} बद्दल call करणार होता. Riya 24/7 उपलब्ध आहे; टॅप करा: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, યાદ અપાવીએ કે આપે {when} એ {topic} વિશે call કરવાનું કહ્યું હતું. Riya 24/7 ઉપલબ્ધ છે; ટેપ કરો: {link}",
  },
  callback_rescheduled: {
    "en-IN": "Aakash Bank: Dear {name}, we're sorry: your specialist callback about {topic} was booked for {old}, when our specialists aren't available. That was our mistake. We've moved it to {when}, the next available time. To choose a different time, tap: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, क्षमा करें: {topic} के बारे में आपका specialist callback {old} के लिए बुक हो गया था, जब हमारे specialists उपलब्ध नहीं होते। यह हमारी गलती थी। हमने इसे {when} पर कर दिया है, जो अगला उपलब्ध समय है। कोई और समय चुनने के लिए टैप करें: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, क्षमस्व: {topic} बद्दलचा तुमचा specialist callback {old} साठी बुक झाला होता, जेव्हा आमचे specialists उपलब्ध नसतात. ही आमची चूक होती. आम्ही तो {when} ला हलवला आहे, जी पुढची उपलब्ध वेळ आहे. दुसरी वेळ निवडण्यासाठी टॅप करा: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, માફ કરશો: {topic} વિશેનો આપનો specialist callback {old} માટે બુક થયો હતો, જ્યારે અમારા specialists ઉપલબ્ધ નથી હોતા. એ અમારી ભૂલ હતી. અમે તેને {when} પર ખસેડ્યો છે, જે આગળનો ઉપલબ્ધ સમય છે. બીજો સમય પસંદ કરવા ટેપ કરો: {link}",
  },
  callback_missed: {
    "en-IN": "Aakash Bank: Dear {name}, we tried to call you about {topic} but couldn't reach you. Talk to Riya any time, 24/7, or pick a new time: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, हमने {topic} के बारे में आपको call किया पर बात नहीं हो पाई। Riya से कभी भी (24/7) बात करें या नया समय चुनें: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, आम्ही {topic} बद्दल तुम्हाला call केला पण संपर्क झाला नाही. Riya शी कधीही (24/7) बोला किंवा नवीन वेळ निवडा: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, અમે {topic} વિશે આપને call કર્યો પણ વાત ન થઈ શકી. Riya સાથે ક્યારેય પણ (24/7) વાત કરો અથવા નવો સમય પસંદ કરો: {link}",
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
  decision_approved: {
    "en-IN": "Aakash Bank: Congratulations {name}, your {card} is approved with a credit limit of {limit}. Your card is being issued; we'll message you when it's on its way. Details: {link}",
    "hi-IN": "Aakash Bank: बधाई हो {name}, आपका {card} {limit} की credit limit के साथ मंज़ूर हो गया है। आपका card जारी किया जा रहा है; भेजे जाने पर हम आपको संदेश भेजेंगे। विवरण: {link}",
    "mr-IN": "Aakash Bank: अभिनंदन {name}, तुमचे {card} {limit} च्या credit limit सह मंजूर झाले आहे. तुमचे card जारी केले जात आहे; पाठवल्यावर आम्ही तुम्हाला संदेश पाठवू. तपशील: {link}",
    "gu-IN": "Aakash Bank: અભિનંદન {name}, આપનું {card} {limit} ની credit limit સાથે મંજૂર થયું છે. આપનું card જારી થઈ રહ્યું છે; મોકલાય ત્યારે અમે આપને સંદેશ મોકલીશું. વિગતો: {link}",
  },
  decision_referred: {
    "en-IN": "Aakash Bank: Dear {name}, thank you for applying for the {card}. Our credit team is reviewing application {id} and will update you within 2 working days. Status: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, {card} के लिए आवेदन करने के लिए धन्यवाद। हमारी credit टीम आवेदन {id} की समीक्षा कर रही है और 2 कार्य दिवसों में आपको सूचित करेगी। स्थिति: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, {card} साठी अर्ज केल्याबद्दल धन्यवाद. आमची credit टीम अर्ज {id} ची तपासणी करत आहे आणि 2 कामकाजाच्या दिवसांत कळवेल. स्थिती: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, {card} માટે અરજી કરવા બદલ આભાર. અમારી credit ટીમ અરજી {id} ની સમીક્ષા કરી રહી છે અને 2 કામકાજના દિવસમાં જાણ કરશે. સ્થિતિ: {link}",
  },
  decision_counter: {
    "en-IN": "Aakash Bank: Dear {name}, we can't approve the {card} right now, but you qualify for the {offer}. It will be issued only if you accept: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, हम अभी {card} मंज़ूर नहीं कर सकते, लेकिन आप {offer} के लिए योग्य हैं। यह केवल आपकी स्वीकृति पर ही जारी होगा: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, आम्ही सध्या {card} मंजूर करू शकत नाही, पण तुम्ही {offer} साठी पात्र आहात. तुम्ही स्वीकारल्यासच ते जारी होईल: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, અમે હાલમાં {card} મંજૂર કરી શકતા નથી, પણ આપ {offer} માટે પાત્ર છો. આપ સ્વીકારો તો જ તે જારી થશે: {link}",
  },
  decision_declined: {
    "en-IN": "Aakash Bank: Dear {name}, we're unable to approve your {card} application at present. Reason: {reasons} You can get a free credit report from any credit bureau once a year. Details: {link}",
    "hi-IN": "Aakash Bank: प्रिय {name}, हम अभी आपका {card} आवेदन मंज़ूर नहीं कर पा रहे हैं। कारण: {reasons} आप साल में एक बार किसी भी credit bureau से मुफ़्त credit report ले सकते हैं। विवरण: {link}",
    "mr-IN": "Aakash Bank: प्रिय {name}, आम्ही सध्या तुमचा {card} अर्ज मंजूर करू शकत नाही. कारण: {reasons} तुम्ही वर्षातून एकदा कोणत्याही credit bureau कडून मोफत credit report घेऊ शकता. तपशील: {link}",
    "gu-IN": "Aakash Bank: પ્રિય {name}, અમે હાલમાં આપની {card} અરજી મંજૂર કરી શકતા નથી. કારણ: {reasons} આપ વર્ષમાં એકવાર કોઈપણ credit bureau પાસેથી મફત credit report મેળવી શકો છો. વિગતો: {link}",
  },
  card_dispatched: {
    "en-IN": "Aakash Bank: Your {card} ending {last4} (limit {limit}) is on its way. When it arrives, activate it here: {link} . We will never ask for your OTP, CVV or PIN.",
    "hi-IN": "Aakash Bank: आपका {card} (आख़िरी अंक {last4}, limit {limit}) भेज दिया गया है। मिलने पर इसे यहाँ activate करें: {link} . हम कभी आपका OTP, CVV या PIN नहीं माँगते।",
    "mr-IN": "Aakash Bank: तुमचे {card} (शेवटचे अंक {last4}, limit {limit}) पाठवले आहे. मिळाल्यावर ते येथे activate करा: {link} . आम्ही कधीही OTP, CVV किंवा PIN विचारत नाही.",
    "gu-IN": "Aakash Bank: આપનું {card} (છેલ્લા અંક {last4}, limit {limit}) મોકલી દેવાયું છે. મળે ત્યારે તેને અહીં activate કરો: {link} . અમે ક્યારેય OTP, CVV કે PIN માંગતા નથી.",
  },
  nudge_activate: {
    "en-IN": "Aakash Bank: Dear {name}, your {card} ending {last4} is ready to use. Activate it here: {link} . As per RBI rules, cards not activated within 30 days of issue are closed.",
    "hi-IN": "Aakash Bank: प्रिय {name}, आपका {card} (आख़िरी अंक {last4}) इस्तेमाल के लिए तैयार है। इसे यहाँ activate करें: {link} . RBI नियमों के अनुसार, जारी होने के 30 दिन में activate न होने पर card बंद हो जाता है।",
    "mr-IN": "Aakash Bank: प्रिय {name}, तुमचे {card} (शेवटचे अंक {last4}) वापरण्यासाठी तयार आहे. ते येथे activate करा: {link} . RBI नियमांनुसार, जारी झाल्यापासून 30 दिवसांत activate न केलेले card बंद केले जाते.",
    "gu-IN": "Aakash Bank: પ્રિય {name}, આપનું {card} (છેલ્લા અંક {last4}) વાપરવા માટે તૈયાર છે. તેને અહીં activate કરો: {link} . RBI નિયમો મુજબ, જારી થયાના 30 દિવસમાં activate ન થયેલું card બંધ થાય છે.",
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
