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

export const FAQ_CATEGORIES = [
  "Applying and eligibility",
  "Fees and charges",
  "Interest, bills and payments",
  "Rewards and benefits",
  "Using your card",
  "Safety and security",
  "Managing or closing your card",
  "Help and complaints",
] as const;
export type FaqCategory = (typeof FAQ_CATEGORIES)[number];
export type FaqItem = { id: string; q: string; a: string; tags: string[]; category?: FaqCategory };

export const FAQ: FaqItem[] = [
  { id: "eligibility-basic", category: "Applying and eligibility", q: "Who is eligible for an Aakash Bank credit card?", a: "Indian residents aged 21 to 60 if salaried, or 21 to 65 if self-employed. The Starter Secured Card is open from age 18, including students. Each card has its own minimum income, and a credit score check is done for all cards except the Starter Secured Card. Approval always depends on the bank's assessment of the full application.", tags: ["eligibility", "age", "who can apply", "criteria"] },
  { id: "documents", category: "Applying and eligibility", q: "What documents are needed to apply?", a: "PAN, Aadhaar for e-KYC, and income proof: the last 3 salary slips or the last 6 months' bank statement for salaried applicants, or the latest ITR for self-employed applicants. Documents are uploaded securely in the application link, and identity is verified there through DigiLocker or Video KYC. Never share PAN, Aadhaar, OTPs or card numbers on a call.", tags: ["documents", "kyc", "pan", "aadhaar", "salary slip", "itr", "proof"] },
  { id: "credit-score", category: "Applying and eligibility", q: "What credit score do I need?", a: "Most cards need a bureau score of about 700 to 770 depending on the card. Customers without a credit history can start with the Starter Secured Card, which is backed by a fixed deposit and needs no score.", tags: ["cibil", "credit score", "bureau", "history", "score"] },
  { id: "score-impact", category: "Applying and eligibility", q: "Does applying affect my credit score?", a: "Checking eligibility with a soft check does not affect your score. A full application involves a hard enquiry, which can lower the score slightly for a short time. Paying the full bill on time every month is the best way to build a strong score.", tags: ["score impact", "hard enquiry", "affect score", "cibil impact"] },
  { id: "apply-process", category: "Applying and eligibility", q: "How do I apply and how long does it take?", a: "We send a secure application link by SMS. The application takes about 10 minutes with e-KYC. Most decisions come within 2 working days, and the card is delivered within 7 working days of approval. A virtual card can be used immediately after approval.", tags: ["apply", "application", "process", "how long", "timeline", "delivery", "virtual card"] },
  { id: "interest-rate", category: "Interest, bills and payments", q: "What is the interest rate?", a: "If you pay the full amount due by the due date, you pay no interest. If you carry a balance, finance charges are 3.6% a month (43.2% a year) on the unpaid amount, calculated from the transaction date. This applies to all cards in this demo catalogue.", tags: ["interest", "finance charge", "apr", "rate", "revolving"] },
  { id: "interest-free", category: "Interest, bills and payments", q: "What is the interest-free period?", a: "Up to 50 days from the purchase date, depending on when in the billing cycle you spend, provided the previous bill was paid in full.", tags: ["interest free", "grace period", "50 days", "billing cycle"] },
  { id: "minimum-due", category: "Interest, bills and payments", q: "What is the minimum amount due?", a: "5% of the outstanding balance or Rs 200, whichever is higher, plus any EMI instalments and overdue amounts. Paying only the minimum avoids late fees but interest is charged on the rest, so paying in full is always better.", tags: ["minimum due", "minimum payment", "mad"] },
  { id: "late-fee", category: "Fees and charges", q: "What are the late payment charges?", a: "Late fees apply only if the minimum due is not paid by the due date: Rs 0 for balances up to Rs 500, Rs 500 for Rs 501 to Rs 10,000, Rs 750 for Rs 10,001 to Rs 25,000, and Rs 1,100 above Rs 25,000. GST applies.", tags: ["late fee", "late payment", "penalty", "charges"] },
  { id: "fee-when-charged", category: "Fees and charges", q: "Do I have to pay the joining fee before approval? Will I get a refund if I'm not approved?", a: "No payment is taken before approval. The joining fee (plus 18% GST) is charged only if your card is approved, and appears on the card's first statement, so if your application is not approved there is nothing to refund. If an approved card is never activated, the bank closes it within 30 days at no cost to you. The only upfront amount is the fixed deposit for the Starter Secured Card, which stays in your name and is returned when the card is closed.", tags: ["refund", "joining fee", "pay before approval", "upfront", "payment link", "not approved", "rejected"] },
  { id: "gst", category: "Fees and charges", q: "Is GST charged on fees?", a: "Yes, 18% GST applies to all fees and charges, including joining fee, annual fee, late fee and finance charges.", tags: ["gst", "tax"] },
  { id: "fee-waiver", category: "Fees and charges", q: "How do annual fee waivers work?", a: "If your total spends in a card year cross the card's threshold, the next year's annual fee is reversed automatically. For example, the Everyday Cashback Card's Rs 499 fee is waived on spends of Rs 1,50,000 a year. The Starter Secured Card is lifetime free.", tags: ["fee waiver", "annual fee", "waive", "free"] },
  { id: "cash-advance", category: "Fees and charges", q: "Can I withdraw cash with the card?", a: "Yes, up to 40% of your credit limit at ATMs, but it is expensive: a cash advance fee of 2.5% (minimum Rs 500) plus finance charges from the day of withdrawal with no interest-free period. We recommend avoiding it.", tags: ["cash withdrawal", "atm", "cash advance"] },
  { id: "forex", category: "Fees and charges", q: "What are the charges on international spends?", a: "Forex markup is 3.5% on Everyday Cashback, Fuel Saver and Starter cards, 2% on Travel Plus, and 1% on Signature Premium, plus GST.", tags: ["forex", "international", "foreign", "markup", "abroad"] },
  { id: "lounge", category: "Rewards and benefits", q: "Which cards give airport lounge access?", a: "Travel Plus gives 4 domestic lounge visits a quarter and 2 international visits a year. Signature Premium gives unlimited domestic and international access for the cardholder and one add-on. Other cards in this catalogue have no lounge access.", tags: ["lounge", "airport", "travel"] },
  { id: "rewards-redeem", category: "Rewards and benefits", q: "How do I redeem reward points?", a: "Redeem in the mobile app or net banking for flights, hotels, vouchers, products or statement credit. Points are valid for 3 years. Travel Plus points are worth Rs 0.50 each on travel bookings, or Rs 0.25 as statement credit.", tags: ["redeem", "reward points", "points value", "expiry"] },
  { id: "cashback-credit", category: "Rewards and benefits", q: "When is cashback credited?", a: "Cashback on the Everyday Cashback Card is credited to the next statement automatically. No redemption is needed.", tags: ["cashback", "credit", "statement"] },
  { id: "emi", category: "Interest, bills and payments", q: "Can I convert purchases into EMIs?", a: "Yes. Purchases above Rs 2,500 can be converted to EMIs of 3 to 24 months in the app. Interest rates start at 14% a year with a processing fee of 1% (minimum Rs 199). Some partner brands offer no-cost EMI.", tags: ["emi", "instalment", "convert", "no cost emi"] },
  { id: "credit-limit", category: "Using your card", q: "How is my credit limit decided?", a: "Based on income, credit score, existing obligations and the card variant. Limits typically start at 1.5 to 3 times monthly income. You can request an increase after 6 months of good repayment.", tags: ["credit limit", "limit", "increase"] },
  { id: "add-on", category: "Using your card", q: "Can I get add-on cards for family?", a: "Yes. Once your card is approved, you (the main cardholder) can request up to 3 free add-on cards for your spouse, parents, siblings or children above 18, in the app or through customer care. They share your credit limit, and you pay the bill. Your family member does not need to apply separately.", tags: ["add on", "add-on", "family", "supplementary", "spouse", "husband", "wife"] },
  { id: "upi", category: "Using your card", q: "Can I use the card on UPI?", a: "Yes, the RuPay variants of the Starter Secured, Everyday Cashback and Fuel Saver cards can be linked to UPI apps to pay at merchant QR codes.", tags: ["upi", "rupay", "qr", "scan and pay"] },
  { id: "lost-card", category: "Safety and security", q: "What if my card is lost or there is a fraudulent transaction?", a: "Block the card instantly in the app or call the 24x7 helpline. You have zero liability for fraudulent transactions after the card is reported. Never share OTPs or your CVV with anyone, including bank staff.", tags: ["lost", "stolen", "fraud", "block", "security", "otp"] },
  { id: "close-card", category: "Managing or closing your card", q: "How do I close the card?", a: "You can request closure in the app or by calling customer care once all dues are cleared. There is no closure fee.", tags: ["close", "cancel", "closure"] },
  { id: "existing-card", category: "Applying and eligibility", q: "I already have a credit card from another bank. Can I still apply?", a: "Yes. Many customers hold two cards, for example one for travel and one for daily spends. Your existing card's repayment record can also help your application.", tags: ["existing card", "second card", "another bank", "already have"] },
  { id: "statement", category: "Interest, bills and payments", q: "When will I get my statement?", a: "Monthly, on your chosen billing date, by email and in the app. The payment due date is 20 days after the statement date.", tags: ["statement", "bill", "billing date", "due date"] },
  { id: "pay-bill", category: "Interest, bills and payments", q: "How can I pay my credit card bill?", a: "Through the app, net banking, UPI, NEFT, auto-debit from any bank account, or at branches. Set up auto-debit to never miss a due date.", tags: ["pay bill", "payment", "auto debit", "autopay"] },
  { id: "contactless", category: "Using your card", q: "Are the cards contactless?", a: "Yes, all cards support tap-to-pay up to Rs 5,000 without a PIN, and you can switch contactless off in the app.", tags: ["contactless", "tap", "nfc", "pin"] },
  { id: "self-employed", category: "Applying and eligibility", q: "Can self-employed people apply?", a: "Yes, with their latest ITR as income proof. The minimum annual income varies by card, for example Rs 4 lakh for Everyday Cashback and Rs 12 lakh for Travel Plus.", tags: ["self employed", "business", "itr", "freelancer"] },
  { id: "students", category: "Applying and eligibility", q: "I am a student without income. Can I get a card?", a: "Students aged 18 or over can get the Starter Secured Card against a fixed deposit, or an add-on card on a parent's account. Under 18, no credit card is possible, not even one against a fixed deposit or an add-on: a credit card is a legal contract, and in India only people aged 18 and over can enter one (Indian Majority Act, 1875). A parent or guardian can open a savings account for a minor at any branch.", tags: ["student", "no income", "college", "under 18", "minor", "school", "too young"] },
  { id: "privacy", category: "Safety and security", q: "How is my data used?", a: "Details shared with your consent are used only to process your application or call you back. You can ask us to stop calling at any time. This web demo does not send data to any bank.", tags: ["privacy", "data", "consent", "spam", "do not call"] },
  { id: "recording-data", category: "Help and complaints", q: "Is this call recorded? Where does my data go?", a: "Yes. Calls with Riya are recorded and transcribed for quality, compliance and to resolve any complaint, as said at the start of the call. Your details are stored in India, used only to help with your card application and service, and never sold. Under the DPDP Act you can ask to see, correct or delete your data, or withdraw consent, through customer care or the grievance officer; some records, such as KYC and call recordings, must be kept for the period the law requires. Calls with Riya are always recorded; this cannot be switched off. If you would prefer not to speak on a recorded line, you can email care@aakashbank.example or read the answers on the FAQ page instead.", tags: ["record", "recording", "recorded", "data", "privacy", "dpdp", "stored", "where does my data go"] },
  { id: "talk-human", category: "Help and complaints", q: "Can I talk to a human?", a: "Yes. I can schedule a callback from a card specialist at a time that suits you.", tags: ["human", "agent", "person", "specialist", "callback"] },
  // ---- Applying and eligibility ----
  { id: "nri", category: "Applying and eligibility", q: "Can NRIs apply?", a: "Aakash Bank credit cards are for Indian residents. NRIs can apply for the Starter Secured Card against an NRO fixed deposit.", tags: ["nri", "non resident", "abroad"] },
  { id: "application-status", category: "Applying and eligibility", q: "How do I check my application status?", a: "Use the reference number from your SMS in the app or on the website, or call customer care on 1800-000-1234. We also send SMS updates at each stage.", tags: ["status", "track", "reference number", "application status"] },
  { id: "rejected", category: "Applying and eligibility", q: "Why might an application be declined, and when can I reapply?", a: "Common reasons are income below the card's minimum, a low credit score, high existing debt, or details that could not be verified. We tell you the main reason by SMS or email. You can reapply after 3 months, or start with the Starter Secured Card.", tags: ["rejected", "declined", "reapply", "not approved"] },
  { id: "video-kyc", category: "Applying and eligibility", q: "How is identity verified?", a: "Through DigiLocker or a short Video KYC call with a bank officer, done in the secure application link. You share PAN and Aadhaar only there, never on a sales call.", tags: ["kyc", "video kyc", "digilocker", "verification", "identity"] },
  { id: "consent-card", category: "Applying and eligibility", q: "Will I get a card I did not ask for?", a: "No. Aakash Bank issues a card only after your explicit consent on the application. If you ever receive a card or an upgrade you did not request, tell us and we will close it at no cost.", tags: ["unsolicited", "consent", "did not ask", "upgrade"] },
  { id: "which-card", category: "Applying and eligibility", q: "Which Aakash Bank credit card is right for me?", a: "Each card has one job. Age 18 to 20, a first card, or a student: the Starter Secured Card, against a fixed deposit. Otherwise your income decides which cards you qualify for (Fuel Saver from Rs 20,000 a month, Everyday Cashback from Rs 25,000, Travel Plus from Rs 75,000, Signature Premium from Rs 2,50,000 for salaried applicants; self-employed applicants use ITR a year). Then your main need picks the card: travel for Signature Premium if you qualify, otherwise Travel Plus; fuel and driving for Fuel Saver; dining and premium spends for Signature Premium; online shopping, groceries and bills for Everyday Cashback. If fees matter most, choose the lower-fee card you qualify for. See the decision tree at the top of this page.", tags: ["which card", "best card", "recommend", "choose", "right card", "suggest"] },
  // ---- Fees and charges ----
  { id: "fees-summary", category: "Fees and charges", q: "What are the joining and annual fees for each card?", a: "Starter Secured: lifetime free. Everyday Cashback: Rs 499 joining and Rs 499 annual, waived on Rs 1,50,000 yearly spend. Fuel Saver: Rs 500 and Rs 500, waived on Rs 50,000. Travel Plus: Rs 2,500 and Rs 2,500, waived on Rs 4,00,000. Signature Premium: Rs 10,000 and Rs 10,000, waived on Rs 10,00,000. GST of 18% applies on all fees.", tags: ["fees", "joining fee", "annual fee", "charges", "cost", "price"] },
  { id: "rent-wallet", category: "Fees and charges", q: "Are there charges on rent, wallet loads or education payments?", a: "Rent payments through third-party apps carry a 1% fee (maximum Rs 3,000 per transaction). Wallet loads above Rs 10,000 a month carry a 1% fee. Education fees paid directly on the school or college website have no fee; through third-party apps, 1%. These transactions do not earn rewards.", tags: ["rent", "wallet", "education", "fee", "third party"] },
  { id: "over-limit", category: "Fees and charges", q: "What happens if I spend above my credit limit?", a: "By default, transactions above your limit are declined. You can opt in to an over-limit facility in the app; if you use it, a fee of 2.5% of the amount over limit (minimum Rs 500) applies. You can opt out any time.", tags: ["over limit", "exceed limit", "overlimit"] },
  { id: "payment-return", category: "Fees and charges", q: "What if my payment bounces?", a: "A returned payment (cheque or auto-debit) costs 2% of the payment amount, minimum Rs 450, plus GST, and a late fee may also apply.", tags: ["bounce", "returned payment", "cheque bounce", "auto debit failed"] },
  { id: "replacement-fee", category: "Fees and charges", q: "Is there a fee for a replacement card?", a: "Rs 100 plus GST for a lost, stolen or damaged card. Replacement is free when the card is renewed on expiry.", tags: ["replacement", "reissue", "damaged card", "new card fee"] },
  { id: "fuel-surcharge", category: "Fees and charges", q: "What is the fuel surcharge waiver?", a: "Fuel stations charge a 1% surcharge on card payments. Most Aakash cards refund it on transactions between Rs 400 and Rs 4,000, up to Rs 250 a month. GST on the surcharge is not refunded.", tags: ["fuel surcharge", "petrol", "surcharge waiver"] },
  // ---- Interest, bills and payments ----
  { id: "billing-date", category: "Interest, bills and payments", q: "Can I change my billing date?", a: "Yes, once a year in the app or by calling customer care. Choose any date from the 1st to the 28th.", tags: ["billing date", "change statement date", "billing cycle"] },
  { id: "balance-transfer", category: "Interest, bills and payments", q: "Can I transfer a balance from another bank's card?", a: "Yes. Move outstanding balances from other banks' cards at 1.5% a month for 6 months, with a processing fee of 1%. Apply in the app after your card is active.", tags: ["balance transfer", "move balance", "other bank card"] },
  { id: "loan-on-card", category: "Interest, bills and payments", q: "Can I take a loan on my credit card?", a: "Eligible customers get pre-approved loans within their limit, from 12% a year with a 1.5% processing fee, repaid in 6 to 48 EMIs. The offer appears in the app.", tags: ["loan on card", "personal loan", "insta loan"] },
  { id: "foreclose-emi", category: "Interest, bills and payments", q: "Can I close an EMI early?", a: "Yes. Foreclosure costs 3% of the outstanding principal plus GST.", tags: ["foreclose emi", "prepay emi", "close emi early"] },
  { id: "credit-reporting", category: "Interest, bills and payments", q: "Do you report my repayments to credit bureaus?", a: "Yes, every month to all four credit information companies. On-time payments help your score; missed payments hurt it. We give you notice before reporting a default.", tags: ["credit bureau", "cibil", "report", "credit information"] },
  // ---- Rewards and benefits ----
  { id: "points-exclusions", category: "Rewards and benefits", q: "Which spends do not earn rewards?", a: "Fuel (except on the Fuel Saver Card at partner stations), rent, wallet loads, EMI conversions, cash withdrawals, fees, government payments and insurance premiums above Rs 25,000 a month.", tags: ["exclusions", "no rewards", "excluded", "not eligible for points"] },
  { id: "welcome-benefit", category: "Rewards and benefits", q: "Is there a welcome benefit?", a: "Travel Plus gives 2,500 bonus points when you spend Rs 25,000 in the first 60 days. Signature Premium gives membership vouchers worth Rs 10,000 after the joining fee is paid. Everyday Cashback gives Rs 250 cashback on your first UPI or online spend within 30 days.", tags: ["welcome", "joining benefit", "bonus", "gift"] },
  { id: "insurance-cover", category: "Rewards and benefits", q: "Do the cards include insurance?", a: "All cards have zero lost-card liability once reported. Travel Plus covers air accidents up to Rs 50 lakh when tickets are bought with the card; Signature Premium covers up to Rs 1 crore plus lost baggage and flight delay.", tags: ["insurance", "cover", "accident", "baggage"] },
  { id: "dining-offers", category: "Rewards and benefits", q: "Are there dining and movie offers?", a: "Signature Premium gives up to 20% off at partner restaurants. Other cards get seasonal offers listed in the app under Offers.", tags: ["dining", "movie", "restaurant", "offers", "discount"] },
  { id: "upgrade", category: "Rewards and benefits", q: "Can I upgrade my card later?", a: "Yes. After 6 months of good repayment you may see upgrade offers in the app. Upgrades happen only with your consent; the new card's fees are explained before you accept.", tags: ["upgrade", "change card", "higher card"] },
  // ---- Using your card ----
  { id: "activation", category: "Using your card", q: "How do I activate the card and set a PIN?", a: "Activate in the app, at any Aakash ATM, or with the OTP-based link in your SMS. Set your PIN in the app or at an ATM. Cards not activated within 30 days of issue are closed after we contact you, at no cost.", tags: ["activate", "activation", "pin", "set pin", "green pin"] },
  { id: "international-usage", category: "Using your card", q: "How do I use my card abroad or on international websites?", a: "International and online usage is off by default for your safety. Switch on international, online or contactless use, and set limits, in the app under Card Controls.", tags: ["international usage", "enable international", "card controls", "abroad", "online usage"] },
  { id: "tokenisation", category: "Using your card", q: "Why do websites ask to save my card as a token?", a: "Merchants can no longer store card numbers. Saving the card as a token replaces the number with a secure code, so your real card details are never stored by the merchant. You can view or delete tokens in the app.", tags: ["token", "tokenisation", "save card"] },
  { id: "spend-limits", category: "Using your card", q: "Can I set my own spending limits?", a: "Yes. Set daily limits for online, contactless, ATM and international use, or switch any of them off, in the app under Card Controls.", tags: ["spend limit", "card controls", "set limit"] },
  { id: "virtual-card", category: "Using your card", q: "Can I use the card before the plastic card arrives?", a: "Yes. After approval, a virtual card appears in the app and can be used online and on UPI right away.", tags: ["virtual card", "digital card", "before delivery"] },
  // ---- Safety and security ----
  { id: "never-share", category: "Safety and security", q: "What will Aakash Bank never ask me for?", a: "We never ask for your OTP, CVV, PIN, full card number, net banking password or UPI PIN, by call, SMS, email or chat. Anyone who asks is a fraudster. Our only toll-free number is 1800-000-1234.", tags: ["never share", "fraud", "phishing", "scam", "otp", "cvv", "pin"] },
  { id: "dispute", category: "Safety and security", q: "How do I dispute a transaction?", a: "Raise a dispute in the app or call customer care within 30 days of the statement. The disputed amount is put on hold, without interest or late fees on it, while we investigate. Most disputes are resolved within 30 to 45 days.", tags: ["dispute", "chargeback", "wrong charge", "unauthorised transaction"] },
  { id: "zero-liability", category: "Safety and security", q: "Am I protected if someone misuses my card?", a: "Yes. You have zero liability for fraudulent transactions reported within 3 working days. Report anything suspicious right away in the app or on 1800-000-1234.", tags: ["zero liability", "misuse", "fraud protection"] },
  { id: "sms-alerts", category: "Safety and security", q: "Will I get alerts for every transaction?", a: "Yes, free SMS and email alerts for every transaction, and app notifications if you turn them on. Keep your mobile number updated with us.", tags: ["alerts", "sms alert", "notification"] },
  // ---- Managing or closing your card ----
  { id: "closure-time", category: "Managing or closing your card", q: "How long does card closure take?", a: "We close the card within 7 working days of your request once dues are paid. If we take longer, we pay you Rs 500 for each day of delay. Unused reward points are credited before closure if you ask.", tags: ["closure time", "close card", "how long close"] },
  { id: "update-details", category: "Managing or closing your card", q: "How do I update my address, mobile or email?", a: "Update email in the app. Mobile number and address changes need verification in the app or at a branch with valid proof.", tags: ["update address", "change mobile", "change email", "update details"] },
  { id: "limit-decrease", category: "Managing or closing your card", q: "Can I reduce my credit limit?", a: "Yes, any time, in the app or through customer care. Limit increases always need your consent.", tags: ["reduce limit", "decrease limit", "lower limit"] },
  // ---- Help and complaints ----
  { id: "customer-care", category: "Help and complaints", q: "How do I contact customer care?", a: "Call 1800-000-1234 (toll-free), Monday to Saturday, 8 AM to 8 PM; card blocking is available 24x7. Email care@aakashbank.example, or use chat in the app.", tags: ["customer care", "contact", "helpline", "phone number", "email"] },
  { id: "complaint", category: "Help and complaints", q: "How do I raise a complaint?", a: "Contact customer care first. If it is not resolved in 7 days, write to the Principal Nodal Officer at nodal@aakashbank.example. If you are not satisfied within 30 days, you can approach the RBI Ombudsman through the RBI's complaint portal.", tags: ["complaint", "grievance", "nodal officer", "ombudsman", "escalate"] },
  { id: "stop-calls", category: "Help and complaints", q: "How do I stop sales calls?", a: "Tell us on the call, reply STOP to our SMS, or register with the national Do Not Disturb registry by sending START 0 to 1909. We remove you within 7 days.", tags: ["stop calls", "dnd", "do not call", "unsubscribe", "spam"] },
];

// ── Facts computed in code, so the model never has to read a fee table ──
const LATE_FEE_SLABS: [number, number][] = [[500, 0], [10000, 500], [25000, 750], [Infinity, 1100]];
export function lateFee(balance: number) {
  return LATE_FEE_SLABS.find(([max]) => balance <= max)![1];
}
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** "1.5 lakh", "8,000", "8000", "15 हज़ार" → rupees. */
function amounts(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/(\d+(?:[.,]\d+)*)\s*(lakh|लाख|हज़ार|हजार|thousand|k\b|हजार)?/gi)) {
    let n = Number(m[1].replace(/,/g, ""));
    const unit = (m[2] ?? "").toLowerCase();
    if (/lakh|लाख/.test(unit)) n *= 100000;
    else if (/हज़ार|हजार|thousand|^k$/.test(unit)) n *= 1000;
    if (n >= 100) out.push(n);
  }
  return out;
}

/** Exact answers for questions that need arithmetic on the bank's tables. Empty when none apply. */
export function computedFacts(text: string): string[] {
  const facts: string[] = [];
  if (/(late|लेट|विलंब|उशीर|મોડ)/i.test(text)) {
    for (const a of amounts(text).slice(0, 2)) facts.push(`For a balance of ${inr(a)}, the late payment fee is ${inr(lateFee(a))} plus 18% GST (charged only if the minimum due isn't paid by the due date).`);
  }
  return facts;
}

/** The card's fees in words Riya can say: "no joining or annual fee" for a free card, never "₹0 plus GST". */
export function feeWords(c: { joiningFee: number; annualFee: number; feeWaiver: string }) {
  if (!c.joiningFee && !c.annualFee) return "no joining fee and no annual fee (lifetime free)";
  const part = (n: number, label: string) => (n ? `${label} ₹${n.toLocaleString("en-IN")} + 18% GST` : `no ${label}`);
  return `${part(c.joiningFee, "joining fee")}, ${part(c.annualFee, "annual fee")}${c.feeWaiver ? ` (${c.feeWaiver})` : ""}`;
}
