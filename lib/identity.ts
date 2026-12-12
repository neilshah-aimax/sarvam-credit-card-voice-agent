// Identity across calls. Data protection first: a stored customer's details are only used on a call
// once the caller has confirmed who they are. Until then Riya treats the caller as new, never reads
// out stored details, and never overwrites the stored name.

import { db, newId, type Call, type Customer, type Identity } from "./store.ts";

const CITY_ALIASES: Record<string, string> = {
  bombay: "mumbai", bengaluru: "bangalore", bengalooru: "bangalore", calcutta: "kolkata", madras: "chennai", gurugram: "gurgaon", poona: "pune",
  baroda: "vadodara", "navi mumbai": "mumbai", thane: "mumbai", "new delhi": "delhi", amdavad: "ahmedabad", "अहमदाबाद": "ahmedabad", "मुंबई": "mumbai",
  "અમદાવાદ": "ahmedabad", "મુંબઈ": "mumbai", "पुणे": "pune", "दिल्ली": "delhi", "बेंगलुरु": "bangalore",
};
export function normCity(c?: string) {
  const s = (c ?? "").toLowerCase().replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim();
  return CITY_ALIASES[s] ?? s;
}
export function normName(n?: string) {
  return (n ?? "").toLowerCase().replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim();
}
/** Names are stored in English letters, exactly as the customer spells them, so they read the same everywhere. */
export function nameProblem(n?: string): string | null {
  if (!n) return null;
  if (/[^\p{Script=Latin}\s.'-]/u.test(n))
    return "Save the name in English letters exactly as the customer spells it (for example 'Neil', not a version in another script). If you are not sure of the spelling, ask them to spell it.";
  return null;
}
export const firstName = (n?: string) => (n ?? "").trim().split(/\s+/)[0] || undefined;

/** True if two names plausibly belong to the same person ("Neil" vs "Neil Shah"). */
export function sameName(a?: string, b?: string) {
  const x = normName(a);
  const y = normName(b);
  if (!x || !y) return false;
  return x === y || x.split(" ")[0] === y.split(" ")[0];
}

const fmt = (iso?: string) =>
  iso ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso)) : "";

/** Past calls (start and end time, summary) for a verified caller, oldest first, excluding this call. */
export async function callHistory(customer: Customer, currentCallId: string, max = 5) {
  const calls = (await Promise.all(customer.callIds.filter((id) => id !== currentCallId).slice(0, max).map((id) => db.getCall(id)))).filter(Boolean) as Call[];
  return calls
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .map((c) => {
      const end = c.endedAt ? ` to ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(c.endedAt))}` : "";
      return `Call on ${fmt(c.startedAt)}${end}: ${c.analytics?.summary ?? "no summary"}${c.analytics?.outcome ? ` Outcome: ${c.analytics.outcome}.` : ""}`;
    });
}

/** What Riya is told about identity on each turn. Stored details are included only after verification. */
export async function identityContext(call: Call, customer: Customer): Promise<string> {
  const id = call.identity ?? { matchedBy: "none", status: "new" };
  if (id.status === "unverified") {
    return [
      `# IDENTITY: NOT VERIFIED`,
      `This ${id.matchedBy === "mobile" ? "mobile number" : "device"} was used before by a customer recorded as "${id.recordName}". Your greeting asked whether you are speaking with them.`,
      `- If the caller says yes: ask them to tell you the city they gave on their last call (do NOT say it yourself), then call confirm_identity with confirms_record_name=true and stated_city.`,
      `- If the caller gives a different name: do not change the record. Politely say our records show someone else on this device, and ask whether they are a different person (for example a family member) or the same customer whose name we have recorded differently. Then call confirm_identity with their answer.`,
      `- Until verified, never mention earlier calls, the recorded city or any other stored detail, even if asked. This protects the customer's data.`,
    ].join("\n");
  }
  if (id.status === "verified") {
    const history = await callHistory(customer, call.id);
    const profile = Object.entries(customer.profile).filter(([k]) => !["contact_consent"].includes(k)).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join("; ");
    const apps = (await db.listApplications()).filter((a) => a.customerId === customer.id);
    const appLines = apps.map((a) => {
      const d = a.decision;
      const state = a.issue
        ? `card ending ${a.issue.last4} ${a.issue.status}${a.issue.status === "active" ? "" : `, limit Rs ${a.issue.limit.toLocaleString("en-IN")}`}`
        : d
          ? `${d.outcome.replace("_", " ")}${d.offerCard ? ` (offered ${d.offerCard})` : ""}${d.reasons.length ? `: ${d.reasons.join(" ")}` : ""}`
          : a.status === "submitted"
            ? a.kycVerified ? "submitted, decision pending" : "submitted, identity check (DigiLocker) pending"
            : a.status === "sent" ? "link sent, not submitted yet" : "being filled";
      return `${a.card} (${a.id}): ${state}`;
    });
    return [
      `# IDENTITY: VERIFIED (${customer.name ?? "customer"})`,
      appLines.length ? `Applications:\n${appLines.map((l) => `- ${l}`).join("\n")}` : "No applications yet.",
      `You may refer to earlier calls naturally, for example "As per our call on 12 December, you had mentioned…". Confirm rather than re-ask what they already told you.`,
      history.length ? `Earlier calls:\n${history.map((h) => `- ${h}`).join("\n")}` : "No earlier analysed calls.",
      `On record: city ${customer.city ?? "unknown"}${profile ? `; ${profile}` : ""}${customer.mobile ? "; consented mobile on file" : ""}.`,
    ].join("\n");
  }
  if (id.status === "different_person") return `# IDENTITY: new customer on a shared device. Treat them as a new customer. Never mention anything about the other person on this device.`;
  if (id.status === "not_verified")
    return `# IDENTITY: could not be confirmed. Continue as a new conversation without using or mentioning any stored details. If they want their earlier record linked, offer a specialist callback to verify.`;
  return `# IDENTITY: new customer.`;
}

/** Handle the confirm_identity tool. Returns the tool result for the model. */
export async function confirmIdentity(
  args: { confirms_record_name?: boolean; stated_name?: string; stated_city?: string; relationship?: string },
  call: Call,
  customer: Customer,
): Promise<{ result: Record<string, unknown>; customer: Customer }> {
  const id: Identity = call.identity ?? { matchedBy: "none", status: "new" };
  const bad = nameProblem(args.stated_name);
  if (bad) return { result: { ok: false, error: bad }, customer };
  if (id.status !== "unverified") return { result: { ok: true, status: id.status, note: "Nothing to verify." }, customer };

  if (args.confirms_record_name === true && (!args.stated_name || sameName(args.stated_name, id.recordName))) {
    if (!args.stated_city) return { result: { ok: false, error: "Ask the caller to tell you the city they gave last time, then call again with stated_city." }, customer };
    if (customer.city && normCity(args.stated_city) === normCity(customer.city)) {
      id.status = "verified";
      call.identity = id;
      const history = await callHistory(customer, call.id);
      return {
        result: { ok: true, verified: true, earlier_calls: history, note: "Verified. Welcome them back and pick up from their earlier calls; mention the date of the last call naturally." },
        customer,
      };
    }
    id.attempts = (id.attempts ?? 0) + 1;
    if (id.attempts >= 2) {
      id.status = "not_verified";
      call.identity = id;
      return { result: { ok: false, verified: false, note: "Could not verify. Do not reveal the recorded city. Continue as a new conversation without stored details; offer a specialist callback if they want their record linked." }, customer };
    }
    call.identity = id;
    return { result: { ok: false, verified: false, note: "That does not match our records. Do not reveal the recorded city. Politely ask once more." }, customer };
  }

  // A different name from the one on record.
  const rel = String(args.relationship ?? "");
  if (rel === "different_person") {
    // Someone else who has used this device before? Switch to their record (still to be verified).
    const others = (await db.listCustomers()).filter(
      (c) => c.id !== customer.id && c.visitorIds.some((v) => customer.visitorIds.includes(v)) && sameName(c.name, args.stated_name),
    );
    if (others[0]) {
      const other = others[0];
      customer.callIds = customer.callIds.filter((c) => c !== call.id);
      await db.saveCustomer(customer);
      other.callIds = [call.id, ...other.callIds.filter((c) => c !== call.id)];
      call.customerId = other.id;
      call.identity = { matchedBy: "device", status: "unverified", recordName: other.name, attempts: 0 };
      return {
        result: { ok: true, switched_record: true, note: `We have a record for ${other.name} on this device. Ask them to confirm the city they gave last time (do not say it), then call confirm_identity with confirms_record_name=true.` },
        customer: other,
      };
    }
    const now = new Date().toISOString();
    const fresh: Customer = {
      id: newId("CUS"),
      name: args.stated_name,
      city: args.stated_city,
      visitorIds: [...customer.visitorIds],
      language: call.language,
      stage: "engaged",
      profile: {},
      callIds: [call.id],
      ip: customer.ip,
      flags: [`Shares a device with ${customer.id}`],
      createdAt: now,
      updatedAt: now,
    };
    customer.callIds = customer.callIds.filter((c) => c !== call.id);
    customer.flags = Array.from(new Set([...(customer.flags ?? []), `Device also used by ${fresh.id}`]));
    await db.saveCustomer(customer);
    for (const v of fresh.visitorIds) await db.linkVisitor(v, fresh.id); // the device now opens as this customer
    call.customerId = fresh.id;
    call.identity = { matchedBy: "none", status: "different_person", note: `Shared device with ${customer.id}` };
    return { result: { ok: true, new_customer: true, note: `Created a new record for ${args.stated_name ?? "the caller"}. Continue with them as a new customer; say nothing about the other person.` }, customer: fresh };
  }
  if (rel === "same_person_new_name") {
    customer.nameHistory = [...(customer.nameHistory ?? []), { name: String(args.stated_name ?? ""), at: new Date().toISOString(), callId: call.id, note: "Caller said they are the same customer but gave a different name" }];
    customer.flags = Array.from(new Set([...(customer.flags ?? []), "Name differs from record: verify with KYC"]));
    id.status = "not_verified";
    id.note = "Name differs from record";
    call.identity = id;
    return {
      result: { ok: true, note: "Noted for our team. Tell the customer that name changes are confirmed with their KYC documents (their name must match their PAN), so for now you will continue without using the stored details. Then continue helping." },
      customer,
    };
  }
  return { result: { ok: false, error: "Ask whether they are a different person (for example a family member) or the same customer with a differently recorded name, then call again with relationship." }, customer };
}
