# Credit card voice agent, built on Sarvam AI

A real-time voice agent that sells credit cards. Open the web app, tap **Start conversation** and speak in English, Hindi or Hinglish. The agent, Riya, learns what you spend on, recommends a card, explains fees, rewards and eligibility from a knowledge base, handles objections, and starts an application or books a callback.

The bank, **Aakash Bank**, and all its cards and fees are **fictional**, created for this demo.

## What it handles

| Scenario | How |
| --- | --- |
| Pitching a card based on needs and profile | The agent asks 2–3 discovery questions, then calls the `recommend_cards` tool, which checks income and credit-history eligibility and ranks cards by the customer's spending |
| Explaining features, fees, rewards, eligibility | Every fact comes from the `search_knowledge_base` tool (BM25 search over the FAQ and card terms), so numbers are never invented |
| Handling objections | Objection playbook in the system prompt: high fees, already have a card, fear of debt, credit-score impact, "need to think", no credit history |
| Capturing interest and details | `capture_lead` creates an application or a callback only after explicit consent and a valid 10-digit mobile; the UI shows the lead, and it can be POSTed to a webhook |
| FAQ answers | 30 sample FAQs plus the 5-card catalogue in `lib/knowledge.ts` |
| Interruptions (barge-in) | Voice activity detection runs in the browser; when you start speaking, the agent's audio stops immediately |
| Compliance guardrails | AI disclosure in the greeting; never promises approval; refuses PAN, Aadhaar, OTP, CVV or card numbers; offers a human callback on request or distress |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    MIC[Microphone] --> VAD[Silero VAD<br/>detects start and end of speech]
    VAD -->|16 kHz WAV per utterance| UI[Next.js page]
    UI -->|plays MP3 sentence by sentence| SPK[Speaker]
    VAD -->|speech starts while agent talks| BARGE[Stop audio: barge-in]
  end
  subgraph Server[Next.js API routes on Vercel]
    STT[/api/stt/]
    CHAT[/api/chat<br/>agent loop/]
    TTS[/api/tts/]
    TOOLS[Tools:<br/>search_knowledge_base<br/>recommend_cards<br/>capture_lead]
    KB[(FAQ + card catalogue<br/>BM25 retrieval)]
  end
  subgraph Sarvam[Sarvam AI APIs]
    SAARAS[Saaras v4<br/>speech-to-text, codemix]
    LLM[Sarvam-105B conversations<br/>reasoning + tool calling]
    BULBUL[Bulbul v3<br/>text-to-speech]
  end
  UI --> STT --> SAARAS
  UI --> CHAT --> LLM
  CHAT <--> TOOLS --> KB
  UI --> TTS --> BULBUL
```

**One turn, step by step**

1. The browser listens continuously. Silero VAD (running locally with ONNX Runtime Web) detects when you start and stop talking and cuts out that utterance.
2. `/api/stt` sends the audio to **Saaras v4** in `codemix` mode with automatic language detection, so "mera EMI kab due hai" comes back with English words in English and Hindi words in Devanagari.
3. `/api/chat` sends the conversation to **Sarvam-105B** with three tools. The model may call tools several times (look up the annual fee, then recommend cards) before writing the reply. Tool results are the only source of product facts.
4. The reply is split into sentences. `/api/tts` voices each with **Bulbul v3** in parallel, and the browser plays them in order, so speech starts after the first sentence instead of the whole reply.
5. If you speak while the agent is talking, the browser stops playback and starts a new turn.

**Which model does what**

| Job | Model | Why |
| --- | --- | --- |
| Hearing the customer | Sarvam **Saaras v4** (`saaras:v4`, mode `codemix`, language `unknown`) | Indian-language and mixed-language recognition with auto language detection |
| Conversation, reasoning, tool calls | Sarvam **Sarvam-105B** (`sarvam-105b-conversations`, falling back to `sarvam-105b`) | Conversational variant tuned for real-time dialogue and natural Indic replies; supports function calling. Thinking is turned off where the API allows, for lower latency |
| Speaking | Sarvam **Bulbul v3** (`bulbul:v3`, speaker `priya`) | Natural Indian voices; language picked from the reply's script (Devanagari → `hi-IN`, otherwise `en-IN`) |
| Detecting speech and interruptions | **Silero VAD v5** (open source, in the browser) | Fast, free, no audio leaves the browser until an utterance is complete |
| Knowledge retrieval | **BM25** keyword search (in code) | 35 short documents don't need a vector database; the tool interface lets you swap in embeddings later |

## Run locally

Requirements: Node 20+ and a Sarvam API key from [dashboard.sarvam.ai](https://dashboard.sarvam.ai).

```bash
npm install
cp .env.example .env.local   # then put your key in SARVAM_API_KEY
npm run dev                  # open http://localhost:3000
npm test                     # unit tests for retrieval, recommender, lead capture
```

## Deploy on Vercel

1. Push this repo to GitHub.
2. In Vercel: **Add New → Project → Import** the repo. Framework is detected as Next.js; keep the defaults.
3. Under **Environment Variables**, add `SARVAM_API_KEY`.
4. Deploy. The build step copies the VAD and ONNX files into `public/vad` automatically.

Use Chrome or Edge. Headphones give the cleanest barge-in, though echo cancellation is on.

## Project layout

```
app/page.tsx            Voice UI: VAD, turn handling, barge-in, transcript, agent activity, latency
app/api/stt/route.ts    Saaras speech-to-text
app/api/chat/route.ts   Agent loop with Sarvam-105B and tool calling
app/api/tts/route.ts    Bulbul text-to-speech
lib/prompt.ts           Persona, conversation flow, objection playbook, guardrails
lib/tools.ts            Tool definitions: knowledge search, recommender, lead capture
lib/knowledge.ts        Sample card catalogue and FAQ (fictional bank)
lib/retrieval.ts        BM25 search
tests/agent.test.ts     Unit tests
```

## Known limits and next steps

- **Latency:** each turn makes three HTTP calls (about 2–3 seconds end to end, shown in the UI). Next step: Sarvam's streaming speech-to-text and text-to-speech over WebSockets, or a LiveKit pipeline with Sarvam plugins.
- **Leads** are shown in the UI and optionally POSTed to `LEAD_WEBHOOK_URL`; production would write to a CRM after OTP verification.
- **Telephony:** the same agent could run on phone lines through Sarvam Voice Agents (Samvaad) or a SIP integration.
- **Evaluation:** add a scripted test set of conversations (objections, Hindi, edge cases) scored for accuracy and compliance before any real deployment.
