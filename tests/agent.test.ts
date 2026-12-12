import { test } from "node:test";
import assert from "node:assert/strict";
import { search } from "../lib/retrieval.ts";
import { recommendCards, runTool, type ToolEvent } from "../lib/tools.ts";
import { splitForSpeech } from "../lib/text.ts";
import { ttsLanguageFor, cleanForSpeech } from "../lib/sarvam.ts";

test("FAQ search finds fee, lounge, score and document answers", () => {
  assert.match(search("what is the late payment fee")[0].text, /late fee/i);
  assert.match(search("airport lounge access")[0].text, /lounge/i);
  assert.match(search("will applying hurt my cibil score")[0].text, /enquiry|score/i);
  assert.match(search("documents needed pan aadhaar")[0].text, /PAN/);
});

test("recommender: frequent traveller with high income gets a travel card first", () => {
  const r = recommendCards({ spend_categories: ["travel", "flights"], monthly_income_inr: 120000, employment: "salaried", travels_often: true });
  assert.equal(r.recommendations[0].name, "Aakash Travel Plus Card");
});

test("recommender: online shopper on 40k gets cashback, not premium cards", () => {
  const r = recommendCards({ spend_categories: ["online shopping", "food delivery"], monthly_income_inr: 40000, employment: "salaried" });
  assert.equal(r.recommendations[0].name, "Aakash Everyday Cashback Card");
  assert.ok(!r.recommendations.some((c) => c.name.includes("Premium") || c.name.includes("Travel")));
});

test("recommender: no credit history gets only the secured card", () => {
  const r = recommendCards({ spend_categories: ["groceries"], has_credit_history: false });
  assert.deepEqual(r.recommendations.map((c) => c.name), ["Aakash Starter Secured Card"]);
});

test("lead capture requires consent and a valid mobile", async () => {
  const ev: ToolEvent[] = [];
  const noConsent = JSON.parse(await runTool("capture_lead", JSON.stringify({ type: "application", name: "Asha", mobile: "9876543210", consent: false }), ev));
  assert.equal(noConsent.ok, false);
  const badMobile = JSON.parse(await runTool("capture_lead", JSON.stringify({ type: "application", name: "Asha", mobile: "12345", consent: true }), ev));
  assert.equal(badMobile.ok, false);
  const ok = JSON.parse(await runTool("capture_lead", JSON.stringify({ type: "callback", name: "Asha", mobile: "+91 98765 43210", consent: true, preferred_time: "tomorrow 6 pm" }), ev));
  assert.equal(ok.ok, true);
  assert.match(ok.lead_id, /^AKB-/);
  assert.equal(ev.filter((e) => e.kind === "lead").length, 1);
});

test("speech helpers", () => {
  assert.equal(ttsLanguageFor("Aapka card ready hai"), "en-IN");
  assert.equal(ttsLanguageFor("आपका card ready है"), "hi-IN");
  assert.equal(cleanForSpeech("<think>x</think> **Hello** there"), "Hello there");
  const chunks = splitForSpeech("Hi. This is a much longer second sentence about annual fees and waivers that goes on. Third one?");
  assert.ok(chunks.length >= 2);
});
