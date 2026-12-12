import { test } from "node:test";
import assert from "node:assert/strict";
import { search } from "../lib/retrieval.ts";
import { recommendCards, missingFields } from "../lib/tools.ts";
import { splitForSpeech } from "../lib/text.ts";
import { cleanForSpeech } from "../lib/sarvam.ts";
import { ttsLanguageFor, languageOfText } from "../lib/lang.ts";
import { turnInstructions } from "../lib/prompt.ts";
import { checkAgentReply, scrubCustomerText, countDeclines, complianceState } from "../lib/compliance.ts";
import { openingLine, partOfDay } from "../lib/greetings.ts";
import { advanceStage } from "../lib/store.ts";

test("FAQ search finds fee, lounge, score and document answers", () => {
  assert.match(search("what is the late payment fee")[0].text, /late fee/i);
  assert.match(search("airport lounge access")[0].text, /lounge/i);
  assert.match(search("documents needed pan aadhaar")[0].text, /PAN/);
});

test("recommender respects eligibility", () => {
  const r = recommendCards({ spend_categories: ["travel", "online shopping"], monthly_income_inr: 50000, employment: "salaried", travels_often: true });
  assert.ok(!r.recommendations.some((c) => c.name === "Aakash Travel Plus Card"));
  assert.ok(r.not_eligible.some((c) => c.name === "Aakash Travel Plus Card"));
  const t = recommendCards({ spend_categories: ["travel"], monthly_income_inr: 120000, employment: "salaried", travels_often: true });
  assert.equal(t.recommendations[0].name, "Aakash Travel Plus Card");
  const s = recommendCards({ spend_categories: ["groceries"], has_credit_history: false });
  assert.deepEqual(s.recommendations.map((c) => c.name), ["Aakash Starter Secured Card"]);
});

test("languages", () => {
  assert.equal(ttsLanguageFor("तुमचं card तयार आहे", "mr-IN"), "mr-IN");
  assert.equal(ttsLanguageFor("તમારું card તૈયાર છે"), "gu-IN");
  assert.equal(languageOfText("मला online shopping साठी चांगलं card हवं आहे.", "gu-IN"), "mr-IN");
  assert.equal(languageOfText("मुझे travel card चाहिए", "mr-IN"), "hi-IN");
  assert.match(turnInstructions({ preferred: "gu-IN", current: "mr-IN", declines: 2 }), /Reply in Marathi[\s\S]*HARD STOP/);
});

test("greetings: time of day, AI and recording disclosure, asks name", () => {
  assert.equal(partOfDay(9), "morning");
  assert.equal(partOfDay(14), "afternoon");
  assert.equal(partOfDay(20), "evening");
  const en = openingLine("en-IN", 9);
  assert.match(en, /^Good morning/);
  assert.match(en, /AI-powered virtual assistant, not a human/);
  assert.match(en, /recorded/);
  assert.match(en, /your name/);
  assert.match(openingLine("gu-IN", 19), /શુભ સાંજ/);
  assert.match(openingLine("mr-IN", 13), /शुभ दुपार/);
  assert.match(openingLine("hi-IN", 8, "Neil"), /Neil/);
});

test("guard blocks restricted asks, misleading claims, slang and human claims", () => {
  const ctx = { declines: 0, pitchingCard: false };
  assert.equal(checkAgentReply("Could you please share your PAN number?", ctx)[0]?.rule, "no_sensitive_data");
  assert.equal(checkAgentReply("Please never share your OTP or PIN with anyone.", ctx).length, 0);
  assert.equal(checkAgentReply("Approval is guaranteed approval for you!", ctx)[0]?.rule, "no_misleading_claims");
  assert.equal(checkAgentReply("Chill bro, it's easy.", ctx)[0]?.rule, "professional_language");
  assert.equal(checkAgentReply("I am a human, don't worry.", ctx)[0]?.rule, "ai_disclosure");
  assert.equal(checkAgentReply("The Travel Plus card is great.", { declines: 2, pitchingCard: true })[0]?.rule, "respect_refusal");
});

test("customer-shared restricted data is masked", () => {
  const r = scrubCustomerText("My PAN is ABCDE1234F and Aadhaar 2345 6789 0123");
  assert.deepEqual(r.found.sort(), ["Aadhaar", "PAN"]);
  assert.doesNotMatch(r.clean, /ABCDE1234F|6789/);
  assert.equal(countDeclines([{ role: "user", content: "I'm not interested" }, { role: "user", content: "नको" }]), 2);
});

test("compliance state", () => {
  const st = complianceState([{ role: "assistant", content: openingLine("en-IN", 10) }], { events: [], consentGiven: false, feesDisclosed: false, applicationCreated: false, ended: false, humanRequested: false, humanOffered: false });
  assert.equal(st.ai_disclosure, "pass");
  assert.equal(st.recording_notice, "pass");
  assert.equal(st.calling_hours, "na");
});

test("funnel stage only moves forward", () => {
  assert.equal(advanceStage("interested", "engaged"), "interested");
  assert.equal(advanceStage("engaged", "application_sent"), "application_sent");
  assert.equal(advanceStage("interested", "not_interested"), "not_interested");
  assert.equal(advanceStage("converted", "not_interested"), "converted");
});

test("speech helpers", () => {
  assert.equal(cleanForSpeech("<think>x</think> **Hello** there"), "Hello there");
  assert.ok(splitForSpeech("Hi. This is a much longer second sentence about annual fees and waivers that goes on. Third one?").length >= 2);
});

test("live application: required fields and allowed questions", () => {
  assert.deepEqual(missingFields({ name: "Neil", mobile: "9876543210", city: "Mumbai" }), ["address_line", "pincode", "employment", "income_range"]);
  const ctx = { declines: 0, pitchingCard: false };
  assert.equal(checkAgentReply("May I have your PIN code, please?", ctx).length, 0);
  assert.equal(checkAgentReply("Could you tell me your full name as it appears on your PAN card?", ctx).length, 0);
  assert.equal(checkAgentReply("कृपया अपना पिन कोड बताइए?", ctx).length, 0);
  assert.equal(checkAgentReply("Please share your ATM PIN.", ctx)[0]?.rule, "no_sensitive_data");
  assert.equal(checkAgentReply("कृपया अपना पिन बताइए?", ctx)[0]?.rule, "no_sensitive_data");
});
