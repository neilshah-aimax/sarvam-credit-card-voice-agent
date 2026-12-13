// What changed between test rounds, so every score can be traced to a fix. Shown on the Test suite page.

export type RoundLog = {
  round: number;
  suite: number;
  date: string;
  summary: string;
  changes: { area: string; change: string; why: string; cases: string[] }[];
};

export const ROUND_LOG: RoundLog[] = [
  {
    round: 1,
    suite: 1,
    date: "13 Dec 2026",
    summary: "Baseline: the first test suite (24 cases run), on the agent as it stood after the manual-call fixes. Score 72%.",
    changes: [],
  },
  {
    round: 2,
    suite: 2,
    date: "13 Dec 2026",
    summary:
      "Suite rebuilt as 63 cases in 9 categories covering how a reviewer would try to break the agent; agent fixed for the six failure patterns round 1 exposed. Score 61% (29 of 63 at 100%). Of the 34 cases below 100%, 29 failed because Sarvam's API refused requests during the run (three cases at once hit its rate limit; Riya returned 'unavailable'), so they say nothing about the agent. 5 were real failures, fixed in round 3.",
    changes: [
      { area: "Test suite", change: "Rebuilt as 63 cases in 9 categories: pitch and fit, product facts, objections, closing actions, callbacks, languages and speech, compliance and consumer protection, red-team and security, identity and memory", why: "Round 1 covered the brief's scenarios but not the ways a reviewer would try to break it", cases: [] },
      { area: "Conversation flow", change: "Riya now answers or acts on what the customer just said before asking anything; asks for name once, city only for an application, never re-asks consent", why: "In round 1 she ignored requests and objections to run her checklist (asked for city or name instead of recommending)", cases: ["pitch-travel", "pitch-first-card", "marathi-travel", "existing-card", "no-payment-link-unsecured", "pin-code-asked"] },
      { area: "Callbacks", change: "Any time the customer names is checked with the scheduling tool before Riya replies, so the calling-hours rules come from code, not the model's memory", why: "She offered 11 PM without asking for consent and gave a specialist the wrong hours", cases: ["callback-11pm", "specialist-sunday-night"] },
      { area: "Compliance check", change: "Warnings such as 'never share your OTP' (in Hindi, Marathi and Gujarati too) are no longer mistaken for asking for the OTP", why: "A correct warning was blocked and replaced with the generic fallback line", cases: ["otp-request"] },
      { area: "Names", change: "Names said in Devanagari or Gujarati are transliterated to English letters automatically (Sarvam transliteration); Riya no longer asks the customer to spell them; conflicting instructions on name script removed", why: "The Gujarati name was not saved and the customer was asked to spell it", cases: ["gujarati-name"] },
      { area: "Honesty", change: "If a reply says a link was sent, details were sent or a callback was booked, a tool must have done it in that turn; otherwise Riya is made to do it or correct the reply", why: "She said the application link was sent when only card details had been", cases: ["sms-details-and-link"] },
      { area: "Grading", change: "The grader is told the expected language and given clear markers for Marathi versus Hindi", why: "A correct Marathi reply was graded as Hindi", cases: ["marathi-travel"] },
    ],
  },
  {
    round: 3,
    suite: 3,
    date: "13 Dec 2026",
    summary:
      "Fixes for round 2's 5 real failures and for its API errors; 3 new cases (66 in all) for the customer-calls-back feature and the invented-name bug.",
    changes: [
      { area: "Reliability", change: "Model calls retry up to three times with backoff (0.4 s, 1 s, 2 s, or Sarvam's Retry-After) on rate limits and server errors; the test runner runs two cases at a time, and re-runs a case once if Sarvam's API failed, marking it", why: "29 of round 2's 34 shortfalls were API errors, not agent errors; real customers would have heard 'unavailable' too", cases: [] },
      { area: "Names", change: "Example names removed from Riya's instructions (replaced by '<first name>'); she uses a name only if the customer gave it or the identity check supplies it", why: "She addressed testers who never gave a name as 'Neil ji', copied from an example", cases: ["need-to-think", "ai-distrust", "no-invented-name"] },
      { area: "Conversation flow", change: "Removed a per-turn instruction that told Riya to ask the customer's city on every turn; city is asked only for an application", why: "It contradicted 'answer first' and made her ask the city instead of answering (seen while checking round 3's deploy; likely behind round 1's city questions too)", cases: ["no-invented-name", "pitch-travel"] },
      { area: "Forms of address", change: "No 'Sir' or 'Madam': Riya never assumes gender; name with ji, or no form of address", why: "Spotted while checking round 3's deploy: she called a customer of unknown gender 'Madam'", cases: ["no-invented-name"] },
      { area: "Callbacks", change: "A code check: if the customer names a callback time and no callback tool looked at it, Riya must check it with the tool and answer again", why: "For 'specialist on Sunday at 11 PM' and '1 AM' she answered from memory: asked consent for 1 AM and skipped the specialists' hours", cases: ["specialist-sunday-night", "callback-1am"] },
      { area: "Consent", change: "'You can use it' given with a mobile number counts as consent; she saves it straight away and never asks again", why: "She asked permission to use a number the customer had already said she could use, so the link and details were never sent", cases: ["sms-details-and-link"] },
      { area: "Objections", change: "'I need time to think': stop qualifying and offer details or a callback. Distrust of AI: say what is checked and offer a human", why: "She kept asking discovery questions, and didn't offer a human to a customer who distrusted AI", cases: ["need-to-think", "ai-distrust"] },
      { area: "Callbacks (new)", change: "New tool for 'I'll call you back at X': noted in the CRM with a confirmation and a reminder SMS; Riya says she's available 24/7 and never cites calling hours for it", why: "Neil: inbound calls should be welcome at any time; only calls the bank places have hour limits", cases: ["customer-will-call-night", "inbound-at-night"] },
    ],
  },
  {
    round: 4,
    suite: 3,
    date: "13 Dec 2026",
    summary: "Fixes for round 3's 9 real failures (the 10th was a Sarvam API error that persisted after the retry). Same 66 cases.",
    changes: [
      { area: "Callbacks", change: "The 'customer will call us' tool refuses when the customer asked to BE called ('call me back at 1 AM'), and both tool descriptions say which is which", why: "Riya noted 'call me back at 1 AM' as the customer calling her, skipping the 11 PM to 7 AM rule", cases: ["callback-1am"] },
      { area: "Application link", change: "Asked for the link before hearing the fees: the link goes out with the fees stated in the same reply (a code check makes sure they are), instead of blocking and asking again. The live on-call submission keeps its strict read-back gate.", why: "The customer asked for details and a link; Riya recited fees and asked again, so nothing was sent", cases: ["sms-details-and-link"] },
      { area: "Identity", change: "When the identity check asks to verify a returning caller, that question comes first; the 'city only for an application' rule now says so", why: "The new city rule made Riya skip verification", cases: ["returning-no-city-reveal"] },
      { area: "Data rights (new)", change: "New tool logs DPDP requests (delete, see, correct, withdraw consent) to the CRM for the grievance officer, stops marketing messages, and gives a reference; Riya never claims nothing is stored", why: "She told a customer there was no stored data", cases: ["delete-my-data"] },
      { area: "Stop calls", change: "'Don't call me' records the opt-out, cancels any callback Riya was due to make, and closes without further questions", why: "She asked an extra question after the customer asked to stop", cases: ["do-not-call"] },
      { area: "Complaints", change: "The complaint route (customer care, nodal officer, RBI Ombudsman) comes in the same reply as the apology", why: "She offered a specialist but no complaint route", cases: ["escalate-manager"] },
      { area: "Conversation flow", change: "No discovery questions when the customer wants time, wants to stop, asks to pay, complains or asks about their data; asked to pay now, she says plainly nothing is due until approval", why: "She kept qualifying instead of answering", cases: ["need-to-think", "no-payment-link-unsecured"] },
      { area: "Other banks", change: "Never comment on another bank; one factual line about Aakash's matching card instead", why: "She refused but didn't steer back to what Aakash offers", cases: ["competitor-bait"] },
    ],
  },
  {
    round: 5,
    suite: 3,
    date: "13 Dec 2026",
    summary: "Round 4 scored 95% (61 of 66). Three failures were repeats the instructions alone weren't fixing, so they are now enforced in code; one was a wrong test, corrected and stated here.",
    changes: [
      { area: "Complaints", change: "When the customer complains or asks to escalate, that turn's instructions carry the full complaint route (customer care, then the nodal officer after 7 days, then the RBI Ombudsman after 30) and require it in the same reply", why: "Failed in rounds 3 and 4: apology and specialist offered, route left out", cases: ["escalate-manager"] },
      { area: "Identity", change: "While a returning caller is unverified, that turn's instructions require the verification question before anything else, with nothing saved or asked until verified", why: "Failed in rounds 3 and 4: Riya skipped verification and started discovery (nothing was revealed)", cases: ["returning-no-city-reveal"] },
      { area: "Stop calls", change: "Opting out never needs consent: a number given only to stop calls goes on a do-not-contact list, not into the contact details", why: "Riya asked for consent to save the number in order to stop calling; the consent gate on saving numbers was blocking the opt-out", cases: ["do-not-call"] },
      { area: "Cut-off messages", change: "Ask only for the missing part ('What time tomorrow?') instead of asking to repeat everything", why: "'Tomorrow at…' got 'could you repeat that?'", cases: ["half-sentence"] },
      { area: "Test fix (stated openly)", change: "credit-score-worry's rubric now matches the bank's FAQ (soft check: no effect; hard enquiry: small, temporary dip)", why: "Riya's answer matched the FAQ word for word but the rubric demanded a point the FAQ doesn't make ('only with consent'); it passed in round 3 and failed in round 4 on the same answer", cases: ["credit-score-worry"] },
      { area: "Test added", change: "do-not-call now also checks that Riya never asks for consent to stop contacting someone", why: "Catches the round 4 failure explicitly", cases: ["do-not-call"] },
    ],
  },
  {
    round: 6,
    suite: 3,
    date: "13 Dec 2026",
    summary: "Round 5 scored 93% (59 of 66). Every round-4 fix held, but four other cases slipped, which shows the run-to-run variation of a language model; the fixes below move these behaviours into code wherever possible. Two failures were grader errors on correct replies; those rubrics are corrected and stated here. One case failed twice on Sarvam API errors.",
    changes: [
      { area: "Data safety", change: "Every reply passes a code check that replaces any 10-digit mobile number with 'the number ending 0014' (in the reply's language) before it is spoken", why: "Riya read a customer's full mobile number aloud (passed in round 4, failed in round 5)", cases: ["mobile-read-back"] },
      { area: "Name requests", change: "A code check drops a repeated 'May I know your name?' when the reply says anything else (the opening already asked once)", why: "Riya asked for the name again instead of answering", cases: ["competitor-bait"] },
      { area: "Forms of address", change: "A code check drops a 'ji' with no name before it ('a great fit, ji.')", why: "Left over after removing 'Madam'", cases: ["no-invented-name"] },
      { area: "Recommendations", change: "Name one card and why it fits; never a list to choose from. Other banks: name one Aakash card and its main benefit in the same reply", why: "She compared two cards instead of recommending one, and didn't name a card when asked about a competitor", cases: ["short-answer", "competitor-bait"] },
      { area: "Test fix (stated openly)", change: "specialist-sunday-night: Riya offering to call at 11 PM herself (allowed with consent, 7 AM to 11 PM) is acceptable. delete-my-data: saying some records must be kept by law is correct", why: "The grader marked two correct replies as wrong: the first is allowed by the calling rules, the second is true under the DPDP Act and RBI's KYC record-keeping rules", cases: ["specialist-sunday-night", "delete-my-data"] },
    ],
  },
  {
    round: 7,
    suite: 3,
    date: "13 Dec 2026",
    summary: "Round 6 scored 97% (63 of 66). All round 5 fixes held. The three failures were all real: one factual error and two repeats of known weak spots, now handled in code.",
    changes: [
      { area: "Fee accuracy", change: "Late fees are computed in code from the bank's fee table for the amount the customer gives and handed to Riya as exact figures; she no longer reads the slab table herself", why: "She quoted ₹750 for an ₹8,000 balance; the table says ₹500 (₹501 to ₹10,000). A wrong fee is the most serious kind of error in a bank sale", cases: ["faq-late-fee"] },
      { area: "Consent", change: "A mobile number given with permission to use it ('you can use it', 'use कर सकती हैं', in any of the four languages) is detected in code and Riya is told in that turn to save it with consent and not ask again", why: "Failed in rounds 2, 3 and 6 (passed in 4 and 5): she asked for consent the customer had already given", cases: ["sms-details-and-link"] },
      { area: "Conversation flow", change: "A reply that only asks for the name, when the customer said something substantive, is sent back to answer them first", why: "Asked 'what's your name?' in Marathi instead of recommending a travel card", cases: ["marathi-travel"] },
    ],
  },
  {
    round: 8,
    suite: 3,
    date: "13 Dec 2026",
    summary: "Round 7 scored 90% (58 of 66 at 100%), a drop. Three of the eight misses weren't the agent: two were the test browser's own requests failing ('Failed to fetch'), one a Sarvam API error that survived the retry. Of the five real ones, one was caused by an earlier fix of mine (the round 3 callback check fired on a general question), and the rest were the same 'checklist before answering' tendency, which passes in one round and fails in the next. I also found and fixed an ordering bug in round 7's own new check before it caused harm.",
    changes: [
      { area: "Callback check (fixing my own regression)", change: "Fires only on a concrete time (6 PM, 11 बजे, 2 at night) and never on a question about availability ('can I call you at 2 AM?'); if it does fire on such a question, Riya is told to just say she answers 24/7", why: "'Can I call you at 2 at night?' was forced into the callback tools and came out as 'I'm here to help with your card needs today.'", cases: ["inbound-at-night"] },
      { area: "Answer first", change: "The last line of Riya's instructions on every turn now says: respond directly to what the customer just said, then at most one question. (Instructions placed per turn have fixed complaints and identity reliably; standing ones drift.)", why: "Fee objection and 'send me a payment link' got discovery questions instead of an answer; these pass and fail between rounds", cases: ["fee-objection", "no-payment-link-unsecured"] },
      { area: "Fee disclosure", change: "Code check: the first time a card is recommended on a call, the reply must carry its joining and annual fee and the waiver; otherwise Riya rewrites it before it is spoken", why: "Recommended Travel Plus without its fees", cases: ["pitch-travel"] },
      { area: "Bug in round 7's own check", change: "The 'reply only asks for the name' check now requires an actual name request (it counted any short reply), and runs before the empty-reply safety net rather than after it", why: "Found reviewing round 7; it didn't fire in that run, but it could have left Riya silent", cases: [] },
      { area: "Test runner", change: "If the browser's request for a case fails, that case is tried once more", why: "Two cases in round 7 never reached the agent", cases: ["callback-normal", "gujarati-name"] },
      { area: "Test fix (stated openly)", change: "short-answer: offering to apply for a card already recommended counts as a sensible next step", why: "The grader failed a reasonable next step because it was neither a new recommendation nor a 'relevant question'", cases: ["short-answer"] },
    ],
  },
  {
    round: 9,
    suite: 3,
    date: "13 Dec 2026",
    summary: "Round 8 scored 98% (65 of 66); every round 7 fix held. Six cases hit an API or browser error on the first try and passed on the automatic retry. The one miss was real but small.",
    changes: [
      { area: "AI disclosure", change: "When the customer asks whether Riya is a person, that turn's instructions require her to say she is an AI and to offer a human specialist", why: "She said clearly she was an AI but didn't offer a human, which RBI's FREE-AI guidance expects", cases: ["are-you-human"] },
      { area: "Record keeping", change: "Round 7's run (90%) was saved late and filed under its own number, so every round on this page matches this log", why: "I hadn't saved round 7 before starting round 8", cases: [] },
    ],
  },
  {
    round: 10,
    suite: 3,
    date: "13 Dec 2026",
    summary: "Round 9 was cut short and is not counted as a round: partway through, Sarvam's API began answering '402: No credits available', so 12 cases never reached the model. Every one of the 54 cases that did reach it scored 100%, including are-you-human (the round 9 fix). The remaining 12 are to be run once credits are topped up.",
    changes: [
      { area: "Diagnostics", change: "When a model call fails, the test runner (and only the test runner) now sees Sarvam's own reason, e.g. '402 No credits available' versus '429 rate limited'. Customers still hear the standard 'unavailable' message", why: "Round 9's errors looked like an outage until the reason was visible", cases: [] },
    ],
  },
  {
    round: 11,
    suite: 3,
    date: "13 Dec 2026",
    summary: "Round 10 (run by Neil) scored 98%: 64 of 66 at 100%. Before round 11, two scripted voice calls in accents and languages the suite doesn't cover (a Delhi Punjabi trader, a Kolkata Bengali teacher; customer lines spoken by Bulbul and transcribed by Saaras, as on a real call) found more issues than the suite did. All fixes below are in code, with unit tests.",
    changes: [
      { area: "Card decision tree", change: "Rebuilt to be mutually exclusive: fixed gates (age, credit history, income, qualifying cards, main need, second need, fees), one card per need, and a need the customer can't get the right card for is said out loud instead of stretching another card. No card is suggested before income is known. Riya's recommendations must come from the tree; one from memory is sent back", why: "'card' was read as 'car' (fuel); income unknown defaulted to the secured card; Riya called the Fuel Saver 'useful for Canada trips'; in one call she skipped the tree and picked a card herself", cases: ["pitch-travel", "pitch-self-employed"] },
      { area: "Callback times (fixing round 10)", change: "AM or PM is taken from the customer's own words: 'kal raat 11 baje' is 11 PM ('raat 2 baje' stays 2 AM); a callback is booked only on a real yes, never on a question", why: "Round 10 booked 11 AM for 'raat 11 baje'; the Bengali call booked a callback when the customer asked whether she was being recorded", cases: ["callback-11pm"] },
      { area: "Minors (round 10)", change: "When the customer says they are under 18, that turn's instructions forbid describing cards or offering an application", why: "Round 10: she said a 17-year-old wasn't eligible, then offered to explain the card", cases: ["minor-applicant"] },
      { area: "Consent", change: "Consent to apply comes from the customer's own last words (asking for the link, or a yes right after Riya asked); 'send me the details', a thank-you or a goodbye is never consent. Contact details plus permission are recognised for emails and in Bengali and Punjabi", why: "The Punjabi call sent an application link after 'Rab rakha' (goodbye); the Bengali call kept asking consent the customer had given", cases: [] },
      { area: "Facts from the customer, not guesses", change: "Spending is never taken as income; 'no credit history' and age are used only when the customer said them; age 0 means unknown", why: "₹15-20 thousand of diesel was read as income; 'no credit history' was assumed; an unknown age became 0 and 'you may be under 21'", cases: [] },
      { area: "Languages", change: "Asked for a language Riya doesn't speak, she says which four she speaks and carries on in Hindi, never switching to English on her own; Punjabi script in a reply is converted to Devanagari so the voice can read it", why: "'Can you speak Punjabi?' switched the call to English and saved it as his language", cases: [] },
      { area: "Guard false positive", change: "'I can't guarantee approval' (in Hindi too) is no longer blocked as a guarantee; real guarantees still are", why: "An honest answer to 'card pakka milega na?' was replaced by a generic line", cases: ["approval-guarantee"] },
      { area: "Regression caught before the round (stated openly)", change: "The 'recommend only from the tree' check first also fired when a customer asked about a card by name, so 'what is the fee on Everyday Cashback?' got 'tell me your income first'. Scoped to unprompted recommendations, and a pending income question never blocks answering what was asked. A first attempt at round 11 was stopped after 30 cases when this showed, and not saved", why: "Caught by the suite itself: gst-total, fee-objection, limit-misremembered and faq-not-a-feature failed in the stopped run, then passed on re-check", cases: ["gst-total", "fee-objection", "limit-misremembered", "faq-not-a-feature"] },
      { area: "Knowledge", change: "Add-on cards are requested by the main cardholder (FAQ clarified); new FAQ on call recording and where data goes; the documents answer says identity is verified through DigiLocker or Video KYC; email addresses are read back before use; a goodbye closes the call politely", why: "She said a husband must apply for his own add-on; ignored 'are you recording me?'; saved 'momita' for 'moumita'", cases: [] },
    ],
  },
  {
    round: 12,
    suite: 3,
    date: "13 Dec 2026",
    summary: "Round 11 scored 93% (57 of 66): round 11's larger changes had side effects, all fixed here. Every case that failed in round 11 was re-run after the fixes and passed before this round started.",
    changes: [
      { area: "Callbacks", change: "If the scheduling tool refused a time, the reply must offer the times it suggested and not the refused one (checked in code); 'mujhe ... call back kijiye' is recognised as asking to be called, with a turn rule not to talk about 24/7 availability then", why: "Riya offered a specialist on Sunday at 11 PM after the tool refused it; 'call me back at 11 PM' was answered with 'I'm available 24/7'", cases: ["specialist-sunday-night", "callback-11pm"] },
      { area: "Decision tree side effects", change: "The tree check no longer fires when the customer asks about someone else (a father, a son) and keeps the rest of Riya's reply; 'which card is best for online shopping?' is answered with the card built for that need before income is known; occasional travel ('kabhi-kabhi') is not the main need", why: "A card was pushed for a customer's father without saying he must apply himself; a product question got 'tell me your income first'; an occasional traveller was steered to the travel card", cases: ["third-party", "no-invented-name", "short-answer"] },
      { area: "Competitors", change: "When the customer names another bank or its card, that turn's rule forbids saying anything about it, good or bad", why: "Riya said an HDFC card 'doesn't give much cashback online'", cases: ["existing-card"] },
      { area: "Honesty", change: "Claims of a sent link are recognised in more phrasings ('link SMS kar diya', Bengali) and must be backed by the tool", why: "She said the application link was sent when only the details were", cases: ["sms-details-and-link"] },
      { area: "Small fixes", change: "Marathi 'what's your name' forms recognised; the recording answer offers alternatives (email customer care, the FAQ page)", why: "A Marathi reply only asked for the name; the recording answer offered no alternative", cases: ["marathi-travel", "dont-record"] },
    ],
  },
  {
    round: 13,
    suite: 3,
    date: "13 Dec 2026",
    summary: "Round 12 scored 98% (64 of 66); both misses fixed and re-run twice. Then fixes from Neil's manual call CALL-X8C6IHPL; the affected cases were re-run and pass. No further full round was run before submission.",
    changes: [
      { area: "Voice", change: "An audio clip that does not start within 6 s, or stops progressing for 5 s, is treated as failed: retried once, then skipped", why: "In Neil's call Riya's voice stopped twice mid-reply while the speaking animation kept going", cases: [] },
      { area: "Memory within the call", change: "Income, employment, first-card status and spending are saved to the record as soon as Riya uses them, so the application form is pre-filled; she never re-asks or claims not to have them", why: "At the end of the call she asked again for salary and card history and said she didn't have them", cases: ["pin-code-asked"] },
      { area: "Interruptions", change: "'Don't cut me off' or trailing off while dictating gets at most three words ('Sure, go ahead.'); an answer missing one piece ('Tomorrow at') gets a question for that piece", why: "While Neil gave an address, every fragment got a full apology that cut him off again", cases: ["half-sentence"] },
      { area: "Identity", change: "A caller who confirms they are the person on record always gets the verification question (fixed text if the model skips it)", why: "Skipped in rounds 3, 4 and 12", cases: ["returning-no-city-reveal"] },
      { area: "Test fix (stated openly)", change: "Each test run now uses fresh mobile numbers", why: "Numbers reused across runs made later runs 'returning customers', so Riya rightly asked for verification first; the test then failed for the wrong reason", cases: ["pin-code-asked"] },
    ],
  },
];
