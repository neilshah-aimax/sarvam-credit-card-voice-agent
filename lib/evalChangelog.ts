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
      "Suite rebuilt as 63 cases in 9 categories covering how a reviewer would try to break the agent; agent fixed for the six failure patterns round 1 exposed.",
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
];
