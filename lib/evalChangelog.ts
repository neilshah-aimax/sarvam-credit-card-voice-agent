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
];
