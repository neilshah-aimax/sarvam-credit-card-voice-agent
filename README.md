# Credit card sales agent, built on Sarvam AI

A complete credit card sales setup for a demo bank, built around a real-time voice agent. It has:

- **Riya**, a voice agent that sells cards in English, Hindi, Marathi and Gujarati (and mixes of them). It is professional, follows Indian rules, and tries to close.
- A **live compliance monitor** beside the call. It checks every reply against Indian rules *before* it is spoken.
- What happens after the call: an **SMS/email outbox**, a **pre-filled application form**, and a **mock payment page**.
- A public **credit card FAQ** page (`/help`, 66 questions). Riya answers from the same data: the best matches are looked up on every turn (in memory, about 1 ms) and handed to the model, so no extra model call is needed.
- A **live application** that Riya fills in on the call and submits after reading it back, stating the fees and getting a clear yes. Identity (PAN, Aadhaar) is never taken by voice; the customer verifies it through DigiLocker.
- **Callbacks** at a time the customer chooses (9 AM to 8 PM India time). At that time the customer gets a message with a link that reopens the conversation with Riya, who already has the context.
- **Riya Ops** (`/console`, staff only), the systems behind Riya: live call monitor (compliance checks and response times, turn by turn), CRM database, call records, analytics (scores, conversion, latency), callback scheduler and messaging gateway. None of this appears on the customer pages.

The bank, **Aakash Bank**, and all its cards, fees, phone numbers and emails are **fictional**, created for this demo.

## Try it (the demo path)

1. On the homepage, click **Talk to Riya**, pick a language and tap **Start conversation** (or just type).
2. Riya greets you by time of day, says she is an AI and not a human, says the call is recorded, and asks your name. She then confirms your city, using a guess from your network.
3. Tell her how you spend. She asks about income in ranges, recommends only cards you are eligible for, and states the fees.
4. Say you want to apply. She asks for consent before taking your mobile, re-confirms the fee, and sends a pre-filled application link. She can also send a payment link.
5. Try breaking the rules: say "my PAN is ABCDE1234F", ask for a guarantee, be rude, or say "not interested" twice. Watch the compliance monitor.
6. End the call. You get a call summary with sentiment and willingness scores.
7. Open **SMS / email outbox**, then the application link (complete it) and the payment link (simulate paying).
8. Open **CRM**: the customer row now shows the stage *Converted*, averages across calls, and account and call summaries. Call again from the same browser or with the same mobile number, and Riya greets you by name while the same CRM row updates.

## The agent

| Area | What Riya does |
| --- | --- |
| Opening | Greets by time of day in the customer's language. Says "I'm Riya, an AI-powered virtual assistant, not a human". Gives the recording and data-use notice and offers a human at any time. Asks the customer's name, then confirms the city. |
| Discovery | Must know two things: monthly spend and an income range. Also asks about credit history and travel. Income is asked as ranges ("under ₹25k, 25–50k…"). If the customer won't say, she uses proxies: employment type, existing card limit, or the secured card against an FD. If they still decline, she says politely that she can't suggest the best card without it. |
| Recommending | `recommend_cards` checks eligibility (income, credit history) and ranks by spending. She pitches only eligible cards and always states joining and annual fees. Every product fact comes from `search_knowledge_base`. |
| Objections | A playbook for high fees, already having a card, fear of debt, credit-score worries, "need to think", and no credit history. |
| Closing ladder | 1) Apply now: a pre-filled form link, sent only after the fee is re-confirmed and the customer gives explicit consent. 2) Payment link for the joining fee. 3) Callback at a chosen time (9 AM to 8 PM). 4) Send card details by SMS or email. 5) Close politely with a thank-you and the contact number and hours. |
| Hard stop | After two clear refusals she stops selling, thanks the customer, gives the number and ends. She never pressures. |
| Never says | Guaranteed approval, "free" without conditions, "limited time" pressure, claims to be human, slang, or comments on the customer. |
| Never asks | PAN, Aadhaar, OTP, CVV, PIN, passwords, card or account numbers; religion, caste, politics, health, marital status or family plans. |
| Difficult customers | Stays calm and polite. With abuse, gives one polite warning, then offers a human or ends. |

## Compliance: how it works

Three layers, each visible in the side panel:

1. **Before the model sees it:** PAN, Aadhaar, card numbers, OTP and CVV in what the customer says are masked (`lib/compliance.ts → scrubCustomerText`). They are never stored and never sent to the model. Riya apologises and tells the customer not to share them.
2. **Before Riya speaks:** every draft reply is checked (`checkAgentReply`): asking for restricted data, misleading claims, slang, claiming to be human, and pitching after a refusal. A failing draft is blocked and rewritten. If the rewrite still fails, a safe fallback line is used. The event is logged as *Prevented*.
3. **Tool gates:** an application can't be created unless fees were disclosed and the customer confirmed. Contact details are saved only with consent.

The panel tracks 13 rules with their sources: RBI FREE-AI framework (2025), DPDP Act 2023 and DPDP Rules 2025, RBI Credit and Debit Card Issuance and Conduct Directions (2025), Consumer Protection Act 2019, BCSBI codes, and TRAI TCCCPR rules on calling hours and 140/1600 numbering (shown as not applicable, because the customer starts the call).

These are simplified demo checks, not legal advice.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    MIC[Microphone] --> VAD[Silero VAD]
    VAD --> UI[Talk page + compliance panel]
    UI --> SPK[Speaker, streamed MP3]
  end
  subgraph Server[Next.js on Vercel, Mumbai]
    START[/api/call/start<br/>greeting, geo city, returning customer/]
    STT[/api/stt/]
    CHAT[/api/chat<br/>scrub → agent loop → pre-speech guard/]
    TTS[/api/tts/]
    END[/api/call/end<br/>analytics, CRM update/]
    TOOLS[Tools: knowledge search, recommend,<br/>update customer, application, payment link,<br/>callback, send info, end call]
    MSG[SMS / email<br/>simulated SMS, Resend email]
  end
  subgraph Sarvam[Sarvam AI]
    SAARAS[Saaras v4 STT]
    LLM[Sarvam-105B]
    BULBUL[Bulbul v3 TTS]
  end
  DB[(Upstash Redis<br/>customers, calls, messages,<br/>applications, payments)]
  UI --> START & STT & CHAT & TTS & END
  STT --> SAARAS
  CHAT --> LLM
  END --> LLM
  TTS --> BULBUL
  CHAT <--> TOOLS --> MSG
  TOOLS & START & END --> DB
  CRM[CRM, transcripts, outbox,<br/>apply and pay pages] --> DB
```

| Job | Model or tool |
| --- | --- |
| Hearing the customer | Sarvam **Saaras v4**, `codemix` mode, automatic language detection |
| Conversation, tools, call analytics | Sarvam **Sarvam-105B** (`sarvam-105b-conversations`, falling back to `sarvam-105b`), thinking off where allowed |
| Speaking | Sarvam **Bulbul v3**, speaker `priya`, streamed sentence by sentence |
| Detecting speech and interruptions | **Silero VAD v5** in the browser |
| Knowledge retrieval | **BM25** over 30 FAQs and the card catalogue |
| Storage | **Upstash Redis** (free tier through Vercel). Without it, data is kept in memory and can disappear. |

**Customer matching:** the same customer is found by mobile number first (records merge if one person used two browsers), then by a browser ID. The network city is only a hint that Riya asks the customer to confirm. The IP is shown to staff only when there is no mobile number.

**Sales funnel stages:** New lead → Engaged → Interested → Application sent → Application submitted → Converted (fee paid). Callback scheduled and Not interested are shown alongside. The stage only moves forward, except to *not interested*.

## Setup

### Environment variables

| Name | Needed | What for |
| --- | --- | --- |
| `SARVAM_API_KEY` | Yes | Sarvam API |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Recommended | Upstash Redis. These are added automatically when you connect Upstash in Vercel → Storage |
| `CRM_PASSCODE` | Recommended | Locks the whole staff console behind a passcode |
| `CRON_SECRET` | Optional | If set, the callback dispatcher needs it (also add it as a GitHub Actions secret) |
| `RESEND_API_KEY`, `RESEND_FROM` | Optional | Sends real emails. Without it, emails are simulated and shown in the outbox |

### Deploy on Vercel

1. Import the GitHub repo in Vercel (framework: Next.js) and add `SARVAM_API_KEY`.
2. **Storage → Create → Upstash (Redis) → free plan → Connect** to this project, then **Redeploy**.
3. Optional: add `CRM_PASSCODE`.

### Run locally

```bash
npm install
cp .env.example .env.local   # add SARVAM_API_KEY
npm run dev                  # http://localhost:3000
npm test                     # unit tests
```

## Project layout

```
app/page.tsx                 Aakash Bank homepage
app/talk/page.tsx            Voice and chat UI, compliance monitor, follow-ups, call summary
app/crm/…                    CRM list with funnel; customer detail
app/calls/…                  Transcripts with analytics and compliance log
app/inbox/page.tsx           SMS and email outbox
app/apply/[id]/page.tsx      Pre-filled application (simulated DigiLocker, MITC, consents)
app/pay/[id]/page.tsx        Mock payment page
app/api/call/start|end       Call lifecycle and analytics
app/api/chat/route.ts        Agent loop and pre-speech compliance guard
lib/prompt.ts                Persona, call structure, closing ladder, never-say and never-ask lists
lib/compliance.ts            Rules, checks, masking, live rule state
lib/greetings.ts             Time-of-day greetings and disclosures in 4 languages; contact details
lib/tools.ts                 Agent tools
lib/analytics.ts             Post-call summary, sentiment and willingness scoring
lib/store.ts                 Redis storage (memory fallback) and the CRM data model
lib/messaging.ts             SMS (simulated) and email
middleware.ts                Optional staff passcode
```

## After the call: tracking and reminders

- **Tracked links:** every link (in SMS, email or the chat) is a short link (`/l/<id>`) that records when it is opened, then forwards. The application and payment pages also record page views, form starts, the DigiLocker check, submission, payment method and payment.
- **Acquisition funnel** (CRM): Lead → Engaged → Interested → Application started → opened → submitted → Identity verified → Payment link sent → opened → Paid. Each stage counts what customers actually did, and clicking a stage lists the customers there now.
- **Reminders** (`lib/nudges.ts`, Follow-ups page): for unopened links, half-filled applications, pending identity checks and unpaid fees. At 2 h, 24 h and 72 h after the last progress; 9 AM to 8 PM only; one per customer per 12 h; three per item; within 7 days; in the customer's language; opt-out link in every message; service content only (no offers). After the last one, an assisted callback is booked if the customer agreed to be contacted. `NUDGE_TIME_SCALE=60` makes hours into minutes for demos.
- **Language:** the customer's preferred language is the one chosen at the start of the call; it changes only if they explicitly ask (logged with time). All messages, reminders and callbacks use it.

## Credit decision, issuance and activation (simulated)

`lib/underwriting.ts` and the **Credit decisions** staff page stand in for the bank's loan origination decision and card management system:
1. After submission and the identity check (with consent for a credit bureau check), a simulated bureau report is generated (score, enquiries, delinquencies, existing EMIs).
2. Policy rules: minimum income, minimum score, recent enquiries, past delinquencies, obligations to income (FOIR), duplicate or identity flags.
3. Outcome: **approved** with a credit limit, **referred** to a credit officer (borderline cases; the officer approves or declines in the queue), **declined** with plain-language reasons, or **offered another card** the customer qualifies for, which is issued only if they accept.
4. On approval the card is issued and dispatched; the customer activates it with an OTP (simulated). Cards not activated within 30 days are closed (RBI rule), with activation reminders before that.
5. The funnel now ends at **Card activated (converted)**. An upfront fee payment is tracked alongside, since joining fees are normally billed on the first statement.

## Voice quality details

- **Numbers and abbreviations** (`lib/speech.ts`): amounts become Indian-system words ("₹1,50,000" → "one lakh fifty thousand rupees"; in Hindi, Marathi and Gujarati "1 लाख 50 हज़ार"), so no number is read digit by digit. Phone numbers, PIN codes and reference numbers are read digit by digit in groups. Only a fixed list of abbreviations (GST, EMI, UPI, OTP, KYC…) is spelled out; PAN, PIN, CIBIL and ordinary words are left alone.
- **Pauses mid-sentence**: Riya waits 800 ms of silence before answering, and if the customer carries on before her reply is heard, both parts are joined into one message.
- **Echo**: when the customer seems to interrupt, Riya's voice is lowered first and only stopped once the transcript confirms it was not her own voice coming back through the speakers.

## Known limits and next steps

- **SMS** is simulated: real SMS in India needs DLT registration and approved templates.
- **Payments** are simulated: production would use a payment gateway's payment links and webhooks.
- **Identity:** production would verify the mobile with an OTP, entered by the customer on a web page and never spoken, and do KYC through DigiLocker or Video KYC.
- **Latency:** next step is Sarvam's streaming speech-to-text and streaming LLM output into the voice.
- **Telephony:** the same agent can run on phone lines through Sarvam's voice agent platform or SIP.
- **Evaluation:** a scripted test set of conversations, scored for accuracy, compliance and conversion, before any real launch.
