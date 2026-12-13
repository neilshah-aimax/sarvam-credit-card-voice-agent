// The card decision tree: which card to suggest from what the customer says on the call.
// Thresholds come from the card catalogue, so the tree, Riya's recommendations and the FAQ page agree.
//
// It is built to be mutually exclusive and collectively exhaustive: the gates run in a fixed order and
// each card owns exactly one need, so one profile always gives one answer.
//
//  Gate 1  Age        under 18 -> no card (can't apply). 18 to 20 -> Starter Secured only.
//  Gate 2  History    the customer SAID they have no credit history (first card, never a loan), or is a
//                     student -> Starter Secured (against a fixed deposit).
//  Gate 3  Income     not known -> no card yet: ask for a range (a range is enough). Never guess.
//  Gate 4  Qualifies  which unsecured cards the income meets (salaried: net a month; self-employed: ITR a year).
//                     None -> Starter Secured.
//  Gate 5  Main need  the first of these the customer has, among cards they qualify for:
//            travel (flights, abroad, lounges)  -> Signature Premium if they qualify for it, else Travel Plus
//            fuel or driving                    -> Fuel Saver
//            dining, luxury or high spend       -> Signature Premium
//            everyday (online, groceries, bills, anything else) -> Everyday Cashback
//          A need whose card they don't qualify for is skipped and reported as "not covered", with what
//          that card needs, so Riya says so honestly instead of stretching another card to fit.
//  Gate 6  Second card  the card for their next need, if different and they qualify.
//  Gate 7  Fees       if fees worry them and the second card is cheaper, lead with it.

import { CARDS, type Card } from "./knowledge.ts";

const byId = (id: string) => CARDS.find((c) => c.id === id)!;
export const SECURED = byId("starter-secured");
export const CASHBACK = byId("everyday-cashback");
export const TRAVEL = byId("travel-plus");
export const PREMIUM = byId("premium-signature");
export const FUEL = byId("fuel-saver");

export type Profile = {
  spend_categories?: string[];
  monthly_income_inr?: number;
  employment?: string;
  has_credit_history?: boolean;
  travels_often?: boolean;
  fee_sensitive?: boolean;
  age?: number;
};

export type Need = "travel" | "fuel" | "premium" | "everyday";

// Word stems per need. A word matches when it starts with a stem (shop -> shopping), except short stems
// marked exact, which must be the whole word ("car" must not match "card").
const NEED_WORDS: Record<Need, { stems: string[]; exact: string[] }> = {
  travel: { stems: ["travel", "flight", "fly", "flying", "hotel", "lounge", "international", "forex", "abroad", "trip", "vacation", "holiday", "airport", "visa", "overseas", "foreign"], exact: [] },
  fuel: { stems: ["fuel", "petrol", "diesel", "commut", "driv", "cng", "mileage", "fortuner", "scooter", "motorbike"], exact: ["car", "cars", "bike", "bikes"] },
  premium: { stems: ["premium", "luxury", "golf", "dining", "restaurant", "lifestyle", "high spend", "big spend"], exact: [] },
  everyday: { stems: ["online", "shop", "grocer", "food", "delivery", "everyday", "daily", "bill", "cashback", "upi", "utilit", "recharge", "household", "kirana", "pharma", "medic"], exact: [] },
};

/** Which needs a list of spending categories names, in the tree's priority order. */
export function needsOf(cats: string[], travelsOften?: boolean): Need[] {
  const words = cats.flatMap((c) => c.toLowerCase().split(/[^a-z]+/)).filter(Boolean);
  const phrase = cats.join(" ").toLowerCase();
  const hit = (n: Need) =>
    NEED_WORDS[n].exact.some((w) => words.includes(w)) ||
    NEED_WORDS[n].stems.some((s) => (s.includes(" ") ? phrase.includes(s) : words.some((w) => w.startsWith(s))));
  // Occasional travel (travels_often false) is not a main need, even if travel is mentioned.
  const out = (["travel", "fuel", "premium", "everyday"] as Need[]).filter((n) => (n === "travel" ? travelsOften !== false && (travelsOften || hit(n)) : hit(n)));
  return out;
}

/** Does this income qualify for the card? Self-employed income is compared on ITR (annual). */
export function qualifies(card: Card, p: Profile) {
  if (!(Number(p.age) > 0)) p = { ...p, age: undefined }; // 0 or blank means not known
  if (card.minCreditScore === null) return p.age === undefined || p.age >= 18;
  if (p.age !== undefined && p.age < 21) return false;
  if (p.has_credit_history === false || p.employment === "student") return false;
  if (p.monthly_income_inr === undefined) return false;
  return p.employment === "self-employed" ? p.monthly_income_inr * 12 >= card.minAnnualIncomeSelfEmployed : p.monthly_income_inr >= card.minMonthlyIncomeSalaried;
}

const NEED_CARD: Record<Need, (can: (c: Card) => boolean) => Card | undefined> = {
  travel: (can) => (can(PREMIUM) ? PREMIUM : can(TRAVEL) ? TRAVEL : undefined),
  fuel: (can) => (can(FUEL) ? FUEL : undefined),
  premium: (can) => (can(PREMIUM) ? PREMIUM : undefined),
  everyday: (can) => (can(CASHBACK) ? CASHBACK : undefined),
};
const NEED_LABEL: Record<Need, string> = { travel: "travel", fuel: "fuel and driving", premium: "dining and premium spends", everyday: "everyday and online spends" };
const NEED_TARGET: Record<Need, Card> = { travel: TRAVEL, fuel: FUEL, premium: PREMIUM, everyday: CASHBACK };

export type TreeResult = {
  primary?: Card;
  alternative?: Card;
  path: string[];
  /** Needs the customer named that neither suggested card covers, and what the right card would need */
  notCovered: { need: string; card: string; requires: string }[];
  /** Set when no card can be suggested yet, with what to ask or say */
  ask?: string;
};

const short = (c: Card) => c.name.replace("Aakash ", "");
const requirement = (c: Card, p: Profile) =>
  p.employment === "self-employed"
    ? `ITR income of Rs ${c.minAnnualIncomeSelfEmployed.toLocaleString("en-IN")}+ a year`
    : `net income of Rs ${c.minMonthlyIncomeSalaried.toLocaleString("en-IN")}+ a month`;

/** Walk the tree for a customer profile: the card to lead with, a second card, and the reasons in order. */
export function walkTree(p: Profile): TreeResult {
  if (!(Number(p.age) > 0)) p = { ...p, age: undefined }; // 0 or blank means not known
  const path: string[] = [];
  const notCovered: TreeResult["notCovered"] = [];
  // Gate 1: age
  if (p.age !== undefined && p.age < 18) {
    path.push("Under 18: cannot apply for a credit card yet");
    return { path, notCovered, ask: "Explain kindly that applicants must be 18 or older; do not collect details." };
  }
  if (p.age !== undefined && p.age < 21) {
    path.push("Aged 18 to 20: only the Starter Secured Card (other cards start at 21)");
    return { primary: SECURED, path, notCovered };
  }
  // Gate 2: credit history (only on the customer's own words)
  if (p.has_credit_history === false || p.employment === "student") {
    path.push(p.employment === "student" ? "Student: the Starter Secured Card builds a credit history" : "No credit history yet: the Starter Secured Card (against a fixed deposit) builds one");
    return { primary: SECURED, path, notCovered };
  }
  // Gate 3: income
  if (p.monthly_income_inr === undefined) {
    path.push("Income not known yet, so no card can be matched");
    return { path, notCovered, ask: "Ask for a rough monthly income range (or ITR a year if self-employed); a range is enough. Do not suggest a card yet." };
  }
  // Gate 4: which cards the income meets
  const ok = CARDS.filter((c) => c.minCreditScore !== null && qualifies(c, p));
  if (!ok.length) {
    path.push("Income is below every unsecured card's minimum: the Starter Secured Card");
    return { primary: SECURED, path, notCovered };
  }
  path.push(`Qualifies for: ${ok.map(short).join(", ")}`);
  const can = (c: Card) => ok.includes(c);
  // Gate 5: main need, in priority order; a need they can't get the card for is reported, not stretched
  const needs = needsOf(p.spend_categories ?? [], p.travels_often);
  const served: { need: Need; card: Card }[] = [];
  for (const n of needs.length ? needs : (["everyday"] as Need[])) {
    const card = NEED_CARD[n](can);
    if (card) {
      if (!served.some((s) => s.card === card)) served.push({ need: n, card });
    } else notCovered.push({ need: NEED_LABEL[n], card: NEED_TARGET[n].name, requires: requirement(NEED_TARGET[n], p) });
  }
  // Nothing they named is covered: the everyday card if they qualify, else the lowest-income card they qualify for
  if (!served.length) {
    const fallback = can(CASHBACK) ? CASHBACK : ok.sort((a, b) => a.minMonthlyIncomeSalaried - b.minMonthlyIncomeSalaried)[0];
    served.push({ need: "everyday", card: fallback });
  }
  let primary = served[0].card;
  let alternative = served[1]?.card; // Gate 6: the card for their next need
  path.push(`Main need is ${NEED_LABEL[served[0].need]}: ${short(primary)}`);
  if (alternative) path.push(`Second need is ${NEED_LABEL[served[1].need]}: ${short(alternative)}`);
  for (const n of notCovered) path.push(`${n.need[0].toUpperCase()}${n.need.slice(1)} is not covered: ${n.card.replace("Aakash ", "")} needs ${n.requires}`);
  // Gate 7: fees
  if (p.fee_sensitive && alternative && alternative.joiningFee < primary.joiningFee) {
    path.push("Fees are a concern: lead with the lower-fee card");
    [primary, alternative] = [alternative, primary];
  }
  return { primary, alternative, path, notCovered };
}

/** The tree in words, for Riya's instructions and the FAQ. */
export const TREE_TEXT = [
  "Gates, in this order (each profile has exactly one answer):",
  "1. Age: under 18 cannot apply; 18 to 20 only the Starter Secured Card.",
  "2. Credit history: only if they SAY it is their first card or they never had a loan, or they are a student: the Starter Secured Card against a fixed deposit of Rs 10,000 or more.",
  "3. Income: not known -> ask for a monthly range (ITR a year if self-employed). Do not suggest a card before you know it.",
  `4. Qualifying cards by net monthly income (salaried; self-employed use ITR a year): Fuel Saver from Rs ${FUEL.minMonthlyIncomeSalaried.toLocaleString("en-IN")}, Everyday Cashback from Rs ${CASHBACK.minMonthlyIncomeSalaried.toLocaleString("en-IN")}, Travel Plus from Rs ${TRAVEL.minMonthlyIncomeSalaried.toLocaleString("en-IN")}, Signature Premium from Rs ${PREMIUM.minMonthlyIncomeSalaried.toLocaleString("en-IN")}.`,
  "5. One card per need, first need wins: travel -> Signature Premium if they qualify, else Travel Plus; fuel or driving -> Fuel Saver; dining or premium spends -> Signature Premium; everyday, online, groceries, bills -> Everyday Cashback.",
  "6. A need whose card they don't qualify for is NOT covered: say so honestly and what that card needs. Never stretch another card to fit (a fuel card is not a travel card).",
  "7. Fees worry them: lead with the lower-fee card they qualify for and mention the waiver.",
].join("\n");
