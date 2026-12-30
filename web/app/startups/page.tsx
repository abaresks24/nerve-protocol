import type { Metadata } from "next";
import { Action, PageHead, Section } from "../components";

export const metadata: Metadata = { title: "Fintechs", description: "Repay a share of revenue. Keep revenue and rate private." };

export default function Startups() {
  return (
    <>
      <PageHead title="Repay a share of revenue. Keep the numbers private." lead="An advance with no equity and no fixed instalment. Each month you prove what you owe." />

      <Section label="A facility" first>
        <p>An underwriter opens one facility per fintech. Each facility fixes these terms.</p>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Term</th><th>What it sets</th><th>Visible on-chain</th></tr></thead>
            <tbody>
              <tr><th scope="row">Advance</th><td>The amount lent, in USD</td><td>Yes</td></tr>
              <tr><th scope="row">Repayment cap</th><td>Total to repay, as a multiple of the advance</td><td>Yes</td></tr>
              <tr><th scope="row">Share of monthly revenue</th><td>The rate applied to revenue each period</td><td>No, only a commitment</td></tr>
              <tr><th scope="row">Covenant</th><td>Minimum revenue per period</td><td>Yes</td></tr>
              <tr><th scope="row">Period and grace</th><td>Repayment cadence and the delay before a default can be declared</td><td>Yes</td></tr>
            </tbody>
          </table>
        </div>
        <p className="note">The amount repaid is public. The rate and the revenue are not.</p>
      </Section>

      <Section label="Each month">
        <ol className="steps">
          <li><span className="k">01</span><span>The oracle signs your revenue for the period.</span></li>
          <li><span className="k">02</span><span>You generate a proof, about 0.3 s on a laptop.</span></li>
          <li><span className="k">03</span><span>You send the repayment and the proof in one transaction.</span></li>
          <li><span className="k">04</span><span>The contract verifies the proof and burns the period so it cannot be replayed.</span></li>
          <li><span className="k">05</span><span>The pool distributes the repayment. When the cap is reached, the facility closes.</span></li>
        </ol>
      </Section>

      <Section label="Paid by bank transfer">
        <p>A fintech does not need a crypto wallet. The advance lands in a mailbox contract that pays it out through a Stellar anchor, as a USD transfer to a bank account. Revenue comes back the same way: the mailbox repays the pool first and pays the rest out.</p>
        <p className="note">Today the payout is simulated with a test account. The anchor flow, KYB and the bank account are not built.</p>
      </Section>

      <Section label="What stays private">
        <div className="tablewrap">
          <table>
            <thead><tr><th>Item</th><th>Public</th></tr></thead>
            <tbody>
              <tr><th scope="row">Monthly revenue</th><td>Hidden</td></tr>
              <tr><th scope="row">Your rate</th><td>Hidden, bound by a commitment</td></tr>
              <tr><th scope="row">Amount repaid</th><td>Public</td></tr>
              <tr><th scope="row">Period</th><td>Public</td></tr>
              <tr><th scope="row">Covenant threshold</th><td>Public</td></tr>
            </tbody>
          </table>
        </div>
        <p className="note">The amount repaid is public. Anyone who knows or guesses your rate can divide and recover revenue, and the underwriter knows both. Month-to-month changes also show a trend. This is selective hiding, not confidentiality.</p>
      </Section>

      <Section label="If you stop paying">
        <p>Past the due date plus grace, the underwriter can declare a default. The outstanding principal is written off against Junior, then Senior. There is no legal layer yet: no assignment of receivables, no enforcement.</p>
        <Action href="/proof">How the proof works</Action>
      </Section>
    </>
  );
}
