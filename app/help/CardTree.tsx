import { CASHBACK, FUEL, PREMIUM, SECURED, TRAVEL } from "@/lib/cardTree";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const short = (n: string) => n.replace("Aakash ", "").replace(" Card", "");

// The same decision tree Riya follows on a call (lib/cardTree.ts), drawn for customers.
export function CardTree() {
  return (
    <section className="panel tree">
      <h2>Which card is right for me?</h2>
      <p className="muted small">Riya follows this same path on a call. Final approval always depends on the bank&apos;s checks.</p>
      <ol className="tree-steps">
        <li>
          <div className="q">Do you have a credit history (a card or loan before)?</div>
          <div className="branches">
            <div className="br"><span className="ans">No, this is my first card</span><span className="card-pill">{short(SECURED.name)}</span><small>Against a fixed deposit of {inr(10000)} or more; builds your score</small></div>
            <div className="br"><span className="ans">Yes</span><small>Go to step 2</small></div>
          </div>
        </li>
        <li>
          <div className="q">What is your monthly income? (salaried: net a month; self-employed: ITR a year)</div>
          <div className="branches">
            <div className="br"><span className="ans">Below {inr(FUEL.minMonthlyIncomeSalaried)}</span><span className="card-pill">{short(SECURED.name)}</span></div>
            <div className="br"><span className="ans">{inr(FUEL.minMonthlyIncomeSalaried)} or more</span><small>Qualifies for {short(FUEL.name)}</small></div>
            <div className="br"><span className="ans">{inr(CASHBACK.minMonthlyIncomeSalaried)} or more</span><small>+ {short(CASHBACK.name)}</small></div>
            <div className="br"><span className="ans">{inr(TRAVEL.minMonthlyIncomeSalaried)} or more</span><small>+ {short(TRAVEL.name)}</small></div>
            <div className="br"><span className="ans">{inr(PREMIUM.minMonthlyIncomeSalaried)} or more</span><small>+ {short(PREMIUM.name)}</small></div>
          </div>
        </li>
        <li>
          <div className="q">Where do you spend the most? (among the cards you qualify for)</div>
          <div className="branches">
            <div className="br"><span className="ans">Travel, flights, lounges</span><span className="card-pill">{short(TRAVEL.name)}</span><small>{short(PREMIUM.name)} if you qualify and spend big</small></div>
            <div className="br"><span className="ans">Fuel and commuting</span><span className="card-pill">{short(FUEL.name)}</span></div>
            <div className="br"><span className="ans">Dining, high spend, premium perks</span><span className="card-pill">{short(PREMIUM.name)}</span></div>
            <div className="br"><span className="ans">Online shopping, groceries, food delivery, bills</span><span className="card-pill">{short(CASHBACK.name)}</span></div>
          </div>
        </li>
        <li>
          <div className="q">Are fees your main concern?</div>
          <div className="branches">
            <div className="br"><span className="ans">Yes</span><small>Choose the lower-fee card you qualify for, and check its fee waiver (for example, {short(CASHBACK.name)}: {CASHBACK.feeWaiver.charAt(0).toLowerCase() + CASHBACK.feeWaiver.slice(1)})</small></div>
          </div>
        </li>
      </ol>
    </section>
  );
}
