// Persistence for customers, calls, messages, applications and payments.
// Uses Upstash Redis (free tier, added from Vercel's Storage tab) when its
// environment variables exist; otherwise falls back to in-memory storage,
// which resets whenever the server restarts (fine for local testing only).

export type Stage =
  | "new"
  | "engaged"
  | "interested"
  | "callback"
  | "application_sent"
  | "application_submitted"
  | "converted"
  | "not_interested";

export const STAGES: { id: Stage; label: string; funnel: boolean }[] = [
  { id: "new", label: "New lead", funnel: true },
  { id: "engaged", label: "Engaged", funnel: true },
  { id: "interested", label: "Interested", funnel: true },
  { id: "callback", label: "Callback scheduled", funnel: true },
  { id: "application_sent", label: "Application sent", funnel: true },
  { id: "application_submitted", label: "Application submitted", funnel: true },
  { id: "converted", label: "Converted (fee paid)", funnel: true },
  { id: "not_interested", label: "Not interested", funnel: false },
];

export const STAGE_RANK: Record<Stage, number> = {
  new: 0,
  engaged: 1,
  interested: 2,
  callback: 3,
  application_sent: 4,
  application_submitted: 5,
  converted: 6,
  not_interested: -1,
};

export type Turn = { role: "user" | "assistant"; content: string; at?: string };

export type ComplianceEvent = {
  at: string;
  rule: string;
  title: string;
  severity: "info" | "prevented" | "breach" | "remediated";
  detail: string;
  action: string;
};

export type CallAnalytics = {
  summary: string;
  sentiment: number; // 0-100
  willingness: number; // 0-100
  stage: Stage;
  productsDiscussed: string[];
  objections: string[];
  nextStep: string;
  keyFacts: Record<string, string>;
  outcome: string;
};

export type Call = {
  id: string;
  customerId: string;
  startedAt: string;
  endedAt?: string;
  language: string;
  city?: string;
  ip?: string;
  interestCard?: string;
  transcript: Turn[];
  compliance: ComplianceEvent[];
  /** Set when a compliance miss needs a person to review the call */
  review?: { status: "open" | "closed"; reasons: string[]; openedAt: string };
  toolLog: string[];
  analytics?: CallAnalytics;
  applicationId?: string;
  /** Set when this call is the customer's booked callback */
  callbackId?: string;
  identity?: Identity;
  /** Explicit requests during the call to change the preferred language */
  languageChanges?: { from: string; to: string; at: string }[];
};

export type Callback = {
  id: string;
  customerId: string;
  callId: string;
  /** When the customer asked to be called back (ISO, UTC) */
  dueAt: string;
  /** As the customer said it, e.g. "tomorrow 6 pm" */
  requested: string;
  topic: string;
  card?: string;
  language: string;
  /** The customer asked for a human specialist rather than Riya */
  specialist?: boolean;
  /** The customer explicitly asked for, and confirmed, a time outside the default 10 AM to 9 PM window */
  outsideHoursConsent?: boolean;
  status: "scheduled" | "reminder_sent" | "dialing" | "completed" | "missed" | "cancelled";
  reminderSentAt?: string;
  completedCallId?: string;
  /** riya_calls (default): the bank calls the customer. customer_calls: the customer said they will call Riya. */
  direction?: "riya_calls" | "customer_calls";
  /** Auto-dial attempts at the booked time (riya_calls only) */
  attempts?: CallAttempt[];
  /** SMS planned for this callback and when each goes out (outside 10 AM to 9 PM they wait for the window) */
  sms?: PlannedSms[];
  /** Why the callback ended as missed, or why it was moved */
  outcome?: string;
  /** The original time, if the bank moved a callback booked at a time the caller isn't available */
  movedFrom?: string;
  createdAt: string;
};

export type CallAttempt = {
  at: string;
  result: "ringing" | "answered" | "no_answer" | "declined";
  /** The customer's page received the ring (false: no Aakash Bank page was open to ring) */
  reached?: boolean;
  callId?: string;
};

export type PlannedSms = {
  kind: "confirmation" | "reminder" | "missed_call" | "rescheduled";
  /** When it is due to go out (ISO) */
  at: string;
  /** Why it waits, e.g. "held until 10 AM: no messages between 9 PM and 10 AM" */
  note?: string;
  sentAt?: string;
  messageId?: string;
  skipped?: string;
};

export type TurnMetrics = { at: string; stt?: number; sttServer?: number; audio?: number; llm?: number; ttsFirst?: number; total?: number; lang?: string; merged?: boolean; typed?: boolean; outcome?: "played" | "greeting" | "voice_failed" | "interrupted" };

export type Customer = {
  id: string;
  name?: string;
  mobile?: string;
  email?: string;
  city?: string;
  ip?: string;
  visitorIds: string[];
  language: string;
  stage: Stage;
  profile: Record<string, string>;
  callIds: string[];
  avgSentiment?: number;
  avgWillingness?: number;
  latestCallSummary?: string;
  accountSummary?: string;
  /** Names given on calls that differ from the record (never overwritten without verification) */
  nameHistory?: { name: string; at: string; callId: string; note: string }[];
  /** Notes for staff, e.g. "Mobile also used by CUS-123 (different name)" */
  flags?: string[];
  createdAt: string;
  updatedAt: string;
};

export type Identity = {
  /** How this call was linked to a stored customer */
  matchedBy: "none" | "device" | "callback" | "mobile";
  /** new: no record; unverified: record found but caller not yet confirmed; verified: confirmed;
   *  different_person: someone else on a shared device (new record); not_verified: could not confirm */
  status: "new" | "unverified" | "verified" | "different_person" | "not_verified";
  recordName?: string;
  attempts?: number;
  note?: string;
};

export type Message = {
  id: string;
  customerId: string;
  channel: "sms" | "email" | "chat";
  to: string;
  body: string;
  link?: string;
  kind: "application" | "payment" | "info" | "callback" | "reminder";
  createdAt: string;
  delivered: "simulated" | "sent" | "failed";
  /** Short link that records each open, then forwards to `link` */
  trackedLink?: string;
  clicks?: number;
  firstClickAt?: string;
  lastClickAt?: string;
  /** What the link is for, so an open can be credited to the right application or payment */
  ref?: { type: "app" | "pay" | "card" | "cb"; id: string };
  language?: string;
};

/** One step in a customer's journey through an application or payment. */
export type JourneyEvent = { step: string; at: string; detail?: string };

export type Application = {
  id: string;
  customerId: string;
  callId?: string;
  card: string;
  fields: Record<string, string>;
  /** draft: being filled live on a call; sent: link sent for self-service; submitted: applied */
  status: "draft" | "sent" | "submitted";
  /** where it was submitted: on the recorded call, or by the customer on the form */
  submittedVia?: "call" | "form";
  kycVerified?: boolean;
  consents?: Record<string, string>;
  journey?: JourneyEvent[];
  decision?: Decision;
  issue?: CardIssue;
  createdAt: string;
  updatedAt?: string;
  submittedAt?: string;
};

/** Result of the (simulated) credit decision. */
export type Decision = {
  outcome: "approved" | "referred" | "declined" | "counter_offer";
  /** Customer-facing reasons (plain language) */
  reasons: string[];
  /** Every rule the engine checked, for staff */
  checks: { rule: string; result: "pass" | "fail" | "refer"; detail: string }[];
  bureau: { score: number | null; enquiries6m: number; activeCards: number; worstDelinquency: string; obligationsMonthly: number; simulated: true };
  limit?: number;
  /** For a counter-offer: the card the customer is eligible for instead */
  offerCard?: string;
  decidedAt: string;
  by: "engine" | "staff";
  staffNote?: string;
};

/** The card once approved (simulated card management system). */
export type CardIssue = {
  last4: string;
  limit: number;
  issuedAt: string;
  status: "issued" | "dispatched" | "delivered" | "active" | "closed";
  dispatchedAt?: string;
  deliveredAt?: string;
  activatedAt?: string;
  closedAt?: string;
  closedReason?: string;
};

export type Payment = {
  id: string;
  customerId: string;
  amount: number;
  purpose: string;
  status: "pending" | "paid";
  card?: string;
  applicationId?: string;
  journey?: JourneyEvent[];
  createdAt: string;
  paidAt?: string;
};

/** Add a journey step (first time only, unless `repeat`), newest last. */
export function addJourney(entity: { journey?: JourneyEvent[] }, step: string, detail?: string, repeat = false) {
  entity.journey = entity.journey ?? [];
  if (!repeat && entity.journey.some((j) => j.step === step)) return false;
  entity.journey.push({ step, at: new Date().toISOString(), detail });
  return true;
}

type Kind = "cust" | "call" | "msg" | "app" | "pay" | "cb";

// ---------- backend ----------
const URL_ = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
export const storageMode = URL_ && TOKEN ? "redis" : "memory";

type Mem = { kv: Map<string, string>; z: Map<string, Map<string, number>> };
const g = globalThis as unknown as { __mem?: Mem };
const mem: Mem = (g.__mem ??= { kv: new Map(), z: new Map() });

async function redis(cmd: (string | number)[]): Promise<unknown> {
  const res = await fetch(URL_!, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  const data = (await res.json()) as { result?: unknown; error?: string };
  if (data.error) throw new Error(data.error);
  return data.result;
}

async function setJSON(key: string, value: unknown) {
  const s = JSON.stringify(value);
  if (storageMode === "redis") await redis(["SET", key, s]);
  else mem.kv.set(key, s);
}

async function getJSON<T>(key: string): Promise<T | null> {
  const s = storageMode === "redis" ? ((await redis(["GET", key])) as string | null) : mem.kv.get(key) ?? null;
  return s ? (JSON.parse(s) as T) : null;
}

async function zadd(set: string, score: number, member: string) {
  if (storageMode === "redis") await redis(["ZADD", set, score, member]);
  else {
    const z = mem.z.get(set) ?? new Map<string, number>();
    z.set(member, score);
    mem.z.set(set, z);
  }
}

async function zrevrange(set: string, n = 200): Promise<string[]> {
  if (storageMode === "redis") return ((await redis(["ZREVRANGE", set, 0, n - 1])) as string[]) ?? [];
  const z = mem.z.get(set);
  if (!z) return [];
  return [...z.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([m]) => m);
}

async function zrem(set: string, member: string) {
  if (storageMode === "redis") await redis(["ZREM", set, member]);
  else mem.z.get(set)?.delete(member);
}

async function mget<T>(keys: string[]): Promise<T[]> {
  if (!keys.length) return [];
  if (storageMode === "redis") {
    const vals = ((await redis(["MGET", ...keys])) as (string | null)[]) ?? [];
    return vals.filter(Boolean).map((v) => JSON.parse(v as string) as T);
  }
  return keys.map((k) => mem.kv.get(k)).filter(Boolean).map((v) => JSON.parse(v as string) as T);
}

export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36).slice(-4).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

async function put(kind: Kind, id: string, value: unknown, listScore = Date.now()) {
  await setJSON(`${kind}:${id}`, value);
  // Records of a test-suite customer go to the test index, so staff pages never show them.
  const owner = kind !== "cust" ? (value as { customerId?: string }).customerId : undefined;
  if (owner && (await zscore("idx:cust-test", owner)) !== null) {
    await zadd(`idx:${kind}-test`, listScore, id);
    return;
  }
  await zadd(`idx:${kind}`, listScore, id);
}

async function get<T>(kind: Kind, id: string) {
  return getJSON<T>(`${kind}:${id}`);
}

async function list<T>(kind: Kind, n = 200) {
  const ids = await zrevrange(`idx:${kind}`, n);
  return mget<T>(ids.map((id) => `${kind}:${id}`));
}

// ---------- test-suite records kept apart ----------
// Each test round creates about 66 customers and their calls. Staff pages list the 200 most recent
// records, so test records used to push real customers off those pages. Test customers and their
// calls now live in their own indexes (idx:cust-test, idx:call-test); the records themselves are
// unchanged and still open directly by id from the Test suite page.
async function zscore(set: string, member: string): Promise<number | null> {
  if (storageMode === "redis") {
    const v = await redis(["ZSCORE", set, member]);
    return v === null || v === undefined ? null : Number(v);
  }
  return mem.z.get(set)?.get(member) ?? null;
}

async function zallWithScores(set: string): Promise<[string, number][]> {
  if (storageMode === "redis") {
    const flat = ((await redis(["ZRANGE", set, 0, -1, "WITHSCORES"])) as string[]) ?? [];
    const out: [string, number][] = [];
    for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], Number(flat[i + 1])]);
    return out;
  }
  return [...(mem.z.get(set)?.entries() ?? [])];
}

async function moveMembers(from: string, to: string, pairs: [string, number][]) {
  for (let i = 0; i < pairs.length; i += 200) {
    const chunk = pairs.slice(i, i + 200);
    if (!chunk.length) continue;
    if (storageMode === "redis") {
      await redis(["ZADD", to, ...chunk.flatMap(([m, sc]) => [sc, m])]);
      await redis(["ZREM", from, ...chunk.map(([m]) => m)]);
    } else for (const [m, sc] of chunk) { await zadd(to, sc, m); await zrem(from, m); }
  }
}

/** Move a test customer and all its calls out of the staff lists. */
async function moveCustomerToTest(c: Customer) {
  const sc = (await zscore("idx:cust", c.id)) ?? Date.now();
  await moveMembers("idx:cust", "idx:cust-test", [[c.id, sc]]);
  const calls: [string, number][] = [];
  for (const id of c.callIds ?? []) {
    const s = await zscore("idx:call", id);
    if (s !== null) calls.push([id, s]);
  }
  await moveMembers("idx:call", "idx:call-test", calls);
}

const OWNED: Kind[] = ["call", "cb", "msg", "app", "pay"];

/** Move every record owned by a test customer into that kind's test index. */
async function moveOwnedToTest(testIds: Set<string>) {
  for (const kind of OWNED) {
    const all = await zallWithScores(`idx:${kind}`);
    const score = new Map(all);
    const move: [string, number][] = [];
    for (let i = 0; i < all.length; i += 100) {
      const recs = await mget<{ id: string; customerId?: string }>(all.slice(i, i + 100).map(([id]) => `${kind}:${id}`));
      for (const r of recs) if (r.customerId && testIds.has(r.customerId)) move.push([r.id, score.get(r.id) ?? Date.now()]);
    }
    await moveMembers(`idx:${kind}`, `idx:${kind}-test`, move);
  }
}

/** Test-suite records of one kind (for grading on the Test suite). */
async function listTest<T>(kind: Kind, n = 500) {
  const ids = await zrevrange(`idx:${kind}-test`, n);
  return mget<T>(ids.map((id) => `${kind}:${id}`));
}

let splitDone: Promise<void> | null = null;
/** One-time move of test records saved before the split. */
function ensureTestSplit() {
  splitDone ??= (async () => {
    const flag = "fix-split-test-records-2026-12-13";
    if (await getJSON<string>(`flag:${flag}`)) return;
    const all = await zallWithScores("idx:cust");
    const score = new Map(all);
    const testCust: [string, number][] = [];
    const callIds: string[] = [];
    for (let i = 0; i < all.length; i += 100) {
      const custs = await mget<Customer>(all.slice(i, i + 100).map(([id]) => `cust:${id}`));
      for (const c of custs)
        if (c.flags?.includes("test")) {
          testCust.push([c.id, score.get(c.id) ?? Date.now()]);
          callIds.push(...(c.callIds ?? []));
        }
    }
    await moveMembers("idx:cust", "idx:cust-test", testCust);
    const callScore = new Map(await zallWithScores("idx:call"));
    await moveMembers("idx:call", "idx:call-test", callIds.filter((id) => callScore.has(id)).map((id) => [id, callScore.get(id)!]));
    await setJSON(`flag:${flag}`, new Date().toISOString());
  })()
    .then(async () => {
      const flag2 = "fix-split-test-records-all-kinds-2026-12-13";
      if (await getJSON<string>(`flag:${flag2}`)) return;
      const testIds = new Set((await zallWithScores("idx:cust-test")).map(([id]) => id));
      await moveOwnedToTest(testIds);
      await setJSON(`flag:${flag2}`, new Date().toISOString());
    })
    .catch((e) => {
    splitDone = null;
    console.error("test split failed", e);
  });
  return splitDone;
}

// ---------- typed API ----------
/** Count a request in a fixed time window; returns the count so far (for rate limits). */
export async function hit(key: string, windowSec: number): Promise<number> {
  const k = `rl:${key}:${Math.floor(Date.now() / 1000 / windowSec)}`;
  if (storageMode === "redis") {
    const n = Number(await redis(["INCR", k]));
    if (n === 1) await redis(["EXPIRE", k, windowSec + 5]).catch(() => {});
    return n;
  }
  const n = Number(mem.kv.get(k) ?? 0) + 1;
  mem.kv.set(k, String(n));
  return n;
}

export const db = {
  getCustomer: (id: string) => get<Customer>("cust", id),
  saveCustomer: async (c: Customer) => {
    c.updatedAt = new Date().toISOString();
    if (c.flags?.includes("test")) {
      await setJSON(`cust:${c.id}`, c);
      await moveCustomerToTest(c);
      return;
    }
    return put("cust", c.id, c);
  },
  listCustomers: async () => {
    await ensureTestSplit();
    return (await list<Customer & { mergedInto?: string }>("cust")).filter((c) => !c.mergedInto);
  },

  getCall: (id: string) => get<Call>("call", id),
  saveCall: (c: Call) => put("call", c.id, c, Date.parse(c.startedAt)),
  listCalls: async () => {
    await ensureTestSplit();
    return list<Call>("call");
  },

  saveMessage: (m: Message) => put("msg", m.id, m, Date.parse(m.createdAt)),
  getMessage: (id: string) => get<Message>("msg", id),
  listMessages: async () => (await ensureTestSplit(), list<Message>("msg")),

  getApplication: (id: string) => get<Application>("app", id),
  saveApplication: (a: Application) => put("app", a.id, a, Date.parse(a.createdAt)),
  listApplications: async () => (await ensureTestSplit(), list<Application>("app")),

  getPayment: (id: string) => get<Payment>("pay", id),
  savePayment: (p: Payment) => put("pay", p.id, p, Date.parse(p.createdAt)),
  listPayments: async () => (await ensureTestSplit(), list<Payment>("pay")),
  listTestPayments: () => listTest<Payment>("pay"),

  getFlag: (key: string) => getJSON<string>(`flag:${key}`),
  setFlag: (key: string, v: string) => setJSON(`flag:${key}`, v),

  getMetrics: async (callId: string) => (await getJSON<TurnMetrics[]>(`metrics:${callId}`)) ?? [],
  addMetrics: async (callId: string, m: TurnMetrics) => {
    const all = (await getJSON<TurnMetrics[]>(`metrics:${callId}`)) ?? [];
    all.push(m);
    await setJSON(`metrics:${callId}`, all.slice(-200));
  },

  getCallback: (id: string) => get<Callback>("cb", id),
  saveCallback: (c: Callback) => put("cb", c.id, c, Date.parse(c.createdAt)),
  listCallbacks: async () => (await ensureTestSplit(), list<Callback>("cb")),
  listTestCallbacks: () => listTest<Callback>("cb"),

  // identity lookups
  findCustomerByVisitor: async (visitorId: string) => {
    const id = await getJSON<string>(`visitor:${visitorId}`);
    return id ? get<Customer>("cust", id) : null;
  },
  linkVisitor: (visitorId: string, customerId: string) => setJSON(`visitor:${visitorId}`, customerId),
  findCustomerByMobile: async (mobile: string) => {
    const id = await getJSON<string>(`mobile:${mobile}`);
    return id ? get<Customer>("cust", id) : null;
  },
  linkMobile: (mobile: string, customerId: string) => setJSON(`mobile:${mobile}`, customerId),
};

/** Move a customer forward in the funnel (never backwards, except to "not interested"). */
export function advanceStage(current: Stage, next: Stage): Stage {
  if (next === "not_interested") return current === "converted" || current === "application_submitted" ? current : "not_interested";
  if (current === "not_interested") return STAGE_RANK[next] >= STAGE_RANK.interested ? next : current;
  return STAGE_RANK[next] > STAGE_RANK[current] ? next : current;
}

/** Merge a duplicate customer record (same mobile) into the main one. */
export async function mergeCustomers(main: Customer, dup: Customer) {
  if (main.id === dup.id) return main;
  main.callIds = [...new Set([...dup.callIds, ...main.callIds])];
  main.visitorIds = [...new Set([...dup.visitorIds, ...main.visitorIds])];
  main.name ??= dup.name;
  main.city ??= dup.city;
  main.email ??= dup.email;
  main.profile = { ...dup.profile, ...main.profile };
  main.stage = advanceStage(main.stage, dup.stage);
  for (const v of main.visitorIds) await db.linkVisitor(v, main.id);
  for (const callId of dup.callIds) {
    const call = await db.getCall(callId);
    if (call) {
      call.customerId = main.id;
      await db.saveCall(call);
    }
  }
  // mark the duplicate as merged so it no longer appears in the CRM list
  await setJSON(`cust:${dup.id}`, { ...dup, mergedInto: main.id });
  await zrem("idx:cust", dup.id);
  return main;
}
