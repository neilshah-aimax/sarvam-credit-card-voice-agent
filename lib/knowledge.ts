// Sample knowledge base for a FICTIONAL bank ("Aakash Bank"), built for this demo.
// All products, fees and rules below are invented for illustration and are not
// the terms of any real bank.

export const BANK_NAME = "Aakash Bank";

export type Card = {
  id: string;
  name: string;
  tagline: string;
  joiningFee: number; // INR, excluding GST
  annualFee: number; // INR, excluding GST
  feeWaiver: string;
  minMonthlyIncomeSalaried: number; // INR net monthly income
  minAnnualIncomeSelfEmployed: number; // INR ITR income
  minCreditScore: number | null; // null = no bureau history required
  bestFor: string[]; // tags used by the recommender
  rewards: string[];
  benefits: string[];
  network: string;
};

export const CARDS: Card[] = [
  {
    id: "starter-secured",
    name: "Aakash Starter Secured Card",
    tagline: "Build your credit history, backed by a fixed deposit",
    joiningFee: 0,
    annualFee: 0,
    feeWaiver: "Lifetime free",
    minMonthlyIncomeSalaried: 0,
    minAnnualIncomeSelfEmployed: 0,
    minCreditScore: null,
    bestFor: ["first card", "no credit history", "students", "build credit", "low income"],
    rewards: ["1 reward point per Rs 150 spent", "1% fuel surcharge waiver on transactions between Rs 400 and Rs 4,000"],
    benefits: [
      "Credit limit up to 90% of a fixed deposit of Rs 10,000 or more",
      "FD keeps earning interest",
      "Repayments are reported to credit bureaus, so a good record builds your score",
      "UPI enabled on RuPay",
    ],
    network: "RuPay",
  },
  {
    id: "everyday-cashback",
    name: "Aakash Everyday Cashback Card",
    tagline: "Simple cashback on online shopping and daily spends",
    joiningFee: 499,
    annualFee: 499,
    feeWaiver: "Annual fee waived if you spend Rs 1,50,000 or more in a card year",
    minMonthlyIncomeSalaried: 25000,
    minAnnualIncomeSelfEmployed: 400000,
    minCreditScore: 720,
    bestFor: ["online shopping", "groceries", "food delivery", "everyday", "cashback", "beginners", "young professionals"],
    rewards: [
      "5% cashback on partner online merchants (shopping, food delivery, quick commerce), up to Rs 1,000 a month",
      "1% cashback on all other spends",
      "Cashback credited automatically to the statement",
    ],
    benefits: ["UPI enabled on RuPay variant", "1% fuel surcharge waiver up to Rs 250 a month", "Zero liability on lost card once reported"],
    network: "Visa or RuPay",
  },
  {
    id: "travel-plus",
    name: "Aakash Travel Plus Card",
    tagline: "Lounge access and low forex markup for frequent travellers",
    joiningFee: 2500,
    annualFee: 2500,
    feeWaiver: "Annual fee waived if you spend Rs 4,00,000 or more in a card year",
    minMonthlyIncomeSalaried: 75000,
    minAnnualIncomeSelfEmployed: 1200000,
    minCreditScore: 750,
    bestFor: ["travel", "flights", "hotels", "international", "lounge", "forex", "frequent flyer"],
    rewards: [
      "5 reward points per Rs 150 on flights and hotels booked through the Aakash Travel portal",
      "2 reward points per Rs 150 on other spends",
      "1 reward point = Rs 0.50 on flights and hotels, or convert to airline miles at 1:1",
    ],
    benefits: [
      "4 complimentary domestic lounge visits a quarter",
      "2 complimentary international lounge visits a year",
      "2% forex markup on international spends",
      "Travel insurance cover up to Rs 50 lakh on air tickets bought with the card",
      "Welcome gift: 2,500 bonus points on spending Rs 25,000 in the first 60 days",
    ],
    network: "Visa",
  },
  {
    id: "premium-signature",
    name: "Aakash Signature Premium Card",
    tagline: "Premium rewards and unlimited lounges for high spenders",
    joiningFee: 10000,
    annualFee: 10000,
    feeWaiver: "Annual fee waived if you spend Rs 10,00,000 or more in a card year",
    minMonthlyIncomeSalaried: 250000,
    minAnnualIncomeSelfEmployed: 3600000,
    minCreditScore: 770,
    bestFor: ["premium", "high spend", "luxury", "golf", "unlimited lounge", "travel", "dining"],
    rewards: ["5 reward points per Rs 150 on all spends (about 3.3% value)", "10X points on partner luxury and dining brands"],
    benefits: [
      "Unlimited domestic and international lounge access for the cardholder and one add-on",
      "1% forex markup",
      "4 complimentary golf rounds a quarter",
      "Dedicated 24x7 concierge",
      "Welcome benefit: annual premium membership vouchers worth Rs 10,000",
    ],
    network: "Visa Infinite",
  },
  {
    id: "fuel-saver",
    name: "Aakash Fuel Saver Card",
    tagline: "Savings on fuel and commuting",
    joiningFee: 500,
    annualFee: 500,
    feeWaiver: "Annual fee waived if you spend Rs 50,000 or more in a card year",
    minMonthlyIncomeSalaried: 20000,
    minAnnualIncomeSelfEmployed: 300000,
    minCreditScore: 700,
    bestFor: ["fuel", "petrol", "commute", "car", "bike", "driving"],
    rewards: [
      "Up to 5% value back on fuel at partner fuel stations, up to Rs 400 a month",
      "1 reward point per Rs 150 on other spends",
    ],
    benefits: ["1% fuel surcharge waiver at all fuel stations, up to Rs 250 a month", "UPI enabled on RuPay"],
    network: "RuPay",
  },
];

export type FaqItem = { id: string; q: string; a: string; tags: string[] };

export const FAQ: FaqItem[] = [
  { id: "eligibility-basic", q: "Who is eligible for an Aakash Bank credit card?", a: "Indian residents aged 21 to 60 if salaried, or 21 to 65 if self-employed. Each card has its own minimum income, and a credit score check is done for all cards except the Starter Secured Card. Approval always depends on the bank's assessment of the full application.", tags: ["eligibility", "age", "who can apply", "criteria"] },
  { id: "documents", q: "What documents are needed to apply?", a: "PAN, Aadhaar for e-KYC, and income proof: the last 3 salary slips or the last 6 months' bank statement for salaried applicants, or the latest ITR for self-employed applicants. Documents are uploaded securely in the application link. Never share PAN, Aadhaar, OTPs or card numbers on a call.", tags: ["documents", "kyc", "pan", "aadhaar", "salary slip", "itr", "proof"] },
  { id: "credit-score", q: "What credit score do I need?", a: "Most cards need a bureau score of about 700 to 770 depending on the card. Customers without a credit history can start with the Starter Secured Card, which is backed by a fixed deposit and needs no score.", tags: ["cibil", "credit score", "bureau", "history", "score"] },
  { id: "score-impact", q: "Does applying affect my credit score?", a: "Checking eligibility with a soft check does not affect your score. A full application involves a hard enquiry, which can lower the score slightly for a short time. Paying the full bill on time every month is the best way to build a strong score.", tags: ["score impact", "hard enquiry", "affect score", "cibil impact"] },
  { id: "apply-process", q: "How do I apply and how long does it take?", a: "We send a secure application link by SMS. The application takes about 10 minutes with e-KYC. Most decisions come within 2 working days, and the card is delivered within 7 working days of approval. A virtual card can be used immediately after approval.", tags: ["apply", "application", "process", "how long", "timeline", "delivery", "virtual card"] },
  { id: "interest-rate", q: "What is the interest rate?", a: "If you pay the full amount due by the due date, you pay no interest. If you carry a balance, finance charges are 3.6% a month (43.2% a year) on the unpaid amount, calculated from the transaction date. This applies to all cards in this demo catalogue.", tags: ["interest", "finance charge", "apr", "rate", "revolving"] },
  { id: "interest-free", q: "What is the interest-free period?", a: "Up to 50 days from the purchase date, depending on when in the billing cycle you spend, provided the previous bill was paid in full.", tags: ["interest free", "grace period", "50 days", "billing cycle"] },
  { id: "minimum-due", q: "What is the minimum amount due?", a: "5% of the outstanding balance or Rs 200, whichever is higher, plus any EMI instalments and overdue amounts. Paying only the minimum avoids late fees but interest is charged on the rest, so paying in full is always better.", tags: ["minimum due", "minimum payment", "mad"] },
  { id: "late-fee", q: "What are the late payment charges?", a: "Late fees apply only if the minimum due is not paid by the due date: Rs 0 for balances up to Rs 500, Rs 500 for Rs 501 to Rs 10,000, Rs 750 for Rs 10,001 to Rs 25,000, and Rs 1,100 above Rs 25,000. GST applies.", tags: ["late fee", "late payment", "penalty", "charges"] },
  { id: "gst", q: "Is GST charged on fees?", a: "Yes, 18% GST applies to all fees and charges, including joining fee, annual fee, late fee and finance charges.", tags: ["gst", "tax"] },
  { id: "fee-waiver", q: "How do annual fee waivers work?", a: "If your total spends in a card year cross the card's threshold, the next year's annual fee is reversed automatically. For example, the Everyday Cashback Card's Rs 499 fee is waived on spends of Rs 1,50,000 a year. The Starter Secured Card is lifetime free.", tags: ["fee waiver", "annual fee", "waive", "free"] },
  { id: "cash-advance", q: "Can I withdraw cash with the card?", a: "Yes, up to 40% of your credit limit at ATMs, but it is expensive: a cash advance fee of 2.5% (minimum Rs 500) plus finance charges from the day of withdrawal with no interest-free period. We recommend avoiding it.", tags: ["cash withdrawal", "atm", "cash advance"] },
  { id: "forex", q: "What are the charges on international spends?", a: "Forex markup is 3.5% on Everyday Cashback, Fuel Saver and Starter cards, 2% on Travel Plus, and 1% on Signature Premium, plus GST.", tags: ["forex", "international", "foreign", "markup", "abroad"] },
  { id: "lounge", q: "Which cards give airport lounge access?", a: "Travel Plus gives 4 domestic lounge visits a quarter and 2 international visits a year. Signature Premium gives unlimited domestic and international access for the cardholder and one add-on. Other cards in this catalogue have no lounge access.", tags: ["lounge", "airport", "travel"] },
  { id: "rewards-redeem", q: "How do I redeem reward points?", a: "Redeem in the mobile app or net banking for flights, hotels, vouchers, products or statement credit. Points are valid for 3 years. Travel Plus points are worth Rs 0.50 each on travel bookings, or Rs 0.25 as statement credit.", tags: ["redeem", "reward points", "points value", "expiry"] },
  { id: "cashback-credit", q: "When is cashback credited?", a: "Cashback on the Everyday Cashback Card is credited to the next statement automatically. No redemption is needed.", tags: ["cashback", "credit", "statement"] },
  { id: "emi", q: "Can I convert purchases into EMIs?", a: "Yes. Purchases above Rs 2,500 can be converted to EMIs of 3 to 24 months in the app. Interest rates start at 14% a year with a processing fee of 1% (minimum Rs 199). Some partner brands offer no-cost EMI.", tags: ["emi", "instalment", "convert", "no cost emi"] },
  { id: "credit-limit", q: "How is my credit limit decided?", a: "Based on income, credit score, existing obligations and the card variant. Limits typically start at 1.5 to 3 times monthly income. You can request an increase after 6 months of good repayment.", tags: ["credit limit", "limit", "increase"] },
  { id: "add-on", q: "Can I get add-on cards for family?", a: "Yes, up to 3 free add-on cards for parents, spouse, siblings or children above 18. They share your credit limit.", tags: ["add on", "family", "supplementary"] },
  { id: "upi", q: "Can I use the card on UPI?", a: "Yes, the RuPay variants of the Starter Secured, Everyday Cashback and Fuel Saver cards can be linked to UPI apps to pay at merchant QR codes.", tags: ["upi", "rupay", "qr", "scan and pay"] },
  { id: "lost-card", q: "What if my card is lost or there is a fraudulent transaction?", a: "Block the card instantly in the app or call the 24x7 helpline. You have zero liability for fraudulent transactions after the card is reported. Never share OTPs or your CVV with anyone, including bank staff.", tags: ["lost", "stolen", "fraud", "block", "security", "otp"] },
  { id: "close-card", q: "How do I close the card?", a: "You can request closure in the app or by calling customer care once all dues are cleared. There is no closure fee.", tags: ["close", "cancel", "closure"] },
  { id: "existing-card", q: "I already have a credit card from another bank. Can I still apply?", a: "Yes. Many customers hold two cards, for example one for travel and one for daily spends. Your existing card's repayment record can also help your application.", tags: ["existing card", "second card", "another bank", "already have"] },
  { id: "statement", q: "When will I get my statement?", a: "Monthly, on your chosen billing date, by email and in the app. The payment due date is 20 days after the statement date.", tags: ["statement", "bill", "billing date", "due date"] },
  { id: "pay-bill", q: "How can I pay my credit card bill?", a: "Through the app, net banking, UPI, NEFT, auto-debit from any bank account, or at branches. Set up auto-debit to never miss a due date.", tags: ["pay bill", "payment", "auto debit", "autopay"] },
  { id: "contactless", q: "Are the cards contactless?", a: "Yes, all cards support tap-to-pay up to Rs 5,000 without a PIN, and you can switch contactless off in the app.", tags: ["contactless", "tap", "nfc", "pin"] },
  { id: "self-employed", q: "Can self-employed people apply?", a: "Yes, with their latest ITR as income proof. The minimum annual income varies by card, for example Rs 4 lakh for Everyday Cashback and Rs 12 lakh for Travel Plus.", tags: ["self employed", "business", "itr", "freelancer"] },
  { id: "students", q: "I am a student without income. Can I get a card?", a: "Students over 18 can get the Starter Secured Card against a fixed deposit, or an add-on card on a parent's account.", tags: ["student", "no income", "college"] },
  { id: "privacy", q: "How is my data used?", a: "Details shared with your consent are used only to process your application or call you back. You can ask us to stop calling at any time. This web demo does not send data to any bank.", tags: ["privacy", "data", "consent", "spam", "do not call"] },
  { id: "talk-human", q: "Can I talk to a human?", a: "Yes. I can schedule a callback from a card specialist at a time that suits you.", tags: ["human", "agent", "person", "specialist", "callback"] },
];
