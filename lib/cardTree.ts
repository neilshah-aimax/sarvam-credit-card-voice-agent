// The card decision tree: which card(s) to suggest from what the customer says on the call.
// Thresholds come from the card catalogue, so the tree, Riya's recommendations and the FAQ page
// always agree. Order of questions = the order Riya asks them.
//
//  1. Credit history?   none (first card, student, no loans) -> Starter Secured (against a fixed deposit)
//  2. Income?           not shared -> explain the best card can't be confirmed; offer Starter Secured
//                       or entry cards subject to checks
//  3. Which cards does the income qualify for? (salaried: net a month; self-employed: ITR a year)
//  4. Main spending, among the cards they qualify for:
//       travel / flights / lounges  -> Travel Plus (Signature Premium if they also qualify and spend big)
//       fuel / commute              -> Fuel Saver
//       high spend / dining / premium -> Signature Premium
//       online shopping, groceries, food delivery, everyday -> Everyday Cashback
//  5. Fee check: if the fee bothers them, the lower-fee card they qualify for, and the waiver threshold.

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
};

const has = (cats: string[], words: string[]) => cats.some((c) => words.some((w) => c.includes(w) || w.includes(c)));
const TRAVEL_WORDS = ["travel", "flight", "hotel", "lounge", "international", "forex", "abroad", "frequent flyer", "trip"];
const FUEL_WORDS = ["fuel", "petrol", "diesel", "commute", "car", "bike", "driving"];
const PREMIUM_WORDS = ["premium", "high spend", "luxury", "golf", "dining", "fine dining"];
const EVERYDAY_WORDS = ["online", "shopping", "grocer", "food", "delivery", "everyday", "bills", "cashback", "upi"];

/** Does this income qualify for the card? Self-employed income is compared on ITR (annual). */
export function qualifies(card: Card, p: Profile) {
  if (card.minCreditScore === null) return true;
  if (p.has_credit_history === false || p.employment === "student") return false;
  if (p.monthly_income_inr === undefined) return false;
  return p.employment === "self-employed" ? p.monthly_income_inr * 12 >= card.minAnnualIncomeSelfEmployed : p.monthly_income_inr >= card.minMonthlyIncomeSalaried;
}

export type TreeResult = { primary: Card; alternative?: Card; path: string[] };

/** Walk the tree for a customer profile: the card to lead with, an alternative, and the reasons in order. */
export function walkTree(p: Profile): TreeResult {
  const cats = (p.spend_categories ?? []).map((c) => c.toLowerCase());
  const path: string[] = [];
  if (p.has_credit_history === false || p.employment === "student") {
    path.push("No credit history yet, so only the secured card (against a fixed deposit) fits");
    return { primary: SECURED, path };
  }
  if (p.monthly_income_inr === undefined) {
    path.push("Income not shared, so no income-based card can be confirmed");
    return { primary: SECURED, path };
  }
  const ok = CARDS.filter((c) => c.minCreditScore !== null && qualifies(c, p));
  path.push(ok.length ? `Income qualifies for: ${ok.map((c) => c.name.replace("Aakash ", "")).join(", ")}` : "Income is below every unsecured card's minimum");
  if (!ok.length) return { primary: SECURED, path };
  const can = (c: Card) => ok.includes(c);
  const travel = p.travels_often || has(cats, TRAVEL_WORDS);
  const fuel = has(cats, FUEL_WORDS);
  const premium = has(cats, PREMIUM_WORDS);
  const everyday = has(cats, EVERYDAY_WORDS);

  let primary: Card | undefined;
  let alternative: Card | undefined;
  if (travel && can(PREMIUM) && (premium || (p.monthly_income_inr ?? 0) >= PREMIUM.minMonthlyIncomeSalaried)) {
    path.push("Travels and qualifies for premium: Signature Premium (unlimited lounges, lowest forex markup)");
    primary = PREMIUM;
    alternative = TRAVEL;
  } else if (travel && can(TRAVEL)) {
    path.push("Main spend is travel: Travel Plus (lounges, lower forex markup)");
    primary = TRAVEL;
    alternative = can(CASHBACK) ? CASHBACK : undefined;
  } else if (fuel && can(FUEL)) {
    path.push("Main spend is fuel or commuting: Fuel Saver");
    primary = FUEL;
    alternative = can(CASHBACK) ? CASHBACK : undefined;
  } else if (premium && can(PREMIUM)) {
    path.push("High spend, dining or premium benefits: Signature Premium");
    primary = PREMIUM;
    alternative = can(TRAVEL) ? TRAVEL : undefined;
  } else if ((everyday || !cats.length || travel) && can(CASHBACK)) {
    path.push(travel ? "Travels, but income is below Travel Plus: Everyday Cashback for now" : "Everyday and online spending: Everyday Cashback");
    primary = CASHBACK;
    alternative = can(FUEL) && fuel ? FUEL : undefined;
  } else {
    primary = ok.sort((a, b) => a.joiningFee - b.joiningFee)[0];
    path.push(`Best match among the cards they qualify for: ${primary.name.replace("Aakash ", "")}`);
  }
  if (p.fee_sensitive && alternative && alternative.joiningFee < primary.joiningFee) {
    path.push("Fees are a concern: lead with the lower-fee card");
    [primary, alternative] = [alternative, primary];
  }
  return { primary, alternative, path };
}

/** The tree in words, for Riya's instructions and the FAQ. */
export const TREE_TEXT = [
  "1. Credit history: if none (first card, student, no loans), suggest only the Starter Secured Card against a fixed deposit of Rs 10,000 or more.",
  "2. Income: ask for a monthly range. If they won't share it, say you can't confirm the best card without it and offer the Starter Secured Card or entry cards subject to checks.",
  `3. Qualifying cards by net monthly income (salaried; self-employed use ITR a year): Fuel Saver from Rs ${FUEL.minMonthlyIncomeSalaried.toLocaleString("en-IN")}, Everyday Cashback from Rs ${CASHBACK.minMonthlyIncomeSalaried.toLocaleString("en-IN")}, Travel Plus from Rs ${TRAVEL.minMonthlyIncomeSalaried.toLocaleString("en-IN")}, Signature Premium from Rs ${PREMIUM.minMonthlyIncomeSalaried.toLocaleString("en-IN")}.`,
  "4. Main spend, among qualifying cards: travel -> Travel Plus (Signature Premium if they qualify and spend big); fuel or commuting -> Fuel Saver; high spend, dining or premium -> Signature Premium; online shopping, groceries, food delivery, bills -> Everyday Cashback.",
  "5. If fees worry them, lead with the lower-fee card they qualify for and mention the fee waiver threshold.",
].join("\n");
