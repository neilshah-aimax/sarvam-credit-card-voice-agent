// One-time data fixes, run on the server the first time a staff page or a call needs the data.
// Each fix runs once (recorded with a flag in the database).
//
// fix-name-script-2026-12-13: a name saved in Gujarati script (નીલ) during a Gujarati call was later
// written as "Neel" in English summaries. Store the name as the customer spells it ("Neil") and correct
// the derived summaries. Call transcripts and submitted applications are records of what was said and
// signed, so they are left exactly as they are.

import { db } from "./store.ts";

const NAME_FIXES: Record<string, string> = { "નીલ": "Neil", "नील": "Neil" };

let ran = false;
export async function runMigrations() {
  if (ran) return;
  ran = true;
  const key = "fix-name-script-2026-12-13";
  if (await db.getFlag(key)) return;
  const customers = await db.listCustomers();
  for (const c of customers) {
    const fixed = c.name ? NAME_FIXES[c.name.trim()] : undefined;
    if (!fixed) continue;
    const re = new RegExp(`\\bNeel\\b|${Object.keys(NAME_FIXES).join("|")}`, "g");
    c.name = fixed;
    if (c.latestCallSummary) c.latestCallSummary = c.latestCallSummary.replace(re, fixed);
    if (c.accountSummary) c.accountSummary = c.accountSummary.replace(re, fixed);
    await db.saveCustomer(c);
    for (const id of c.callIds) {
      const call = await db.getCall(id);
      if (!call?.analytics) continue;
      call.analytics.summary = call.analytics.summary.replace(re, fixed);
      call.analytics.nextStep = call.analytics.nextStep.replace(re, fixed);
      if (call.identity?.recordName) call.identity.recordName = fixed;
      await db.saveCall(call);
    }
  }
  await db.setFlag(key, new Date().toISOString());
}
