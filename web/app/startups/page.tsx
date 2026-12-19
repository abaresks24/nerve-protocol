import type { Metadata } from "next";
import { Action, PageHead, Section } from "../components";

export const metadata: Metadata = { title: "Startups", description: "Repay a share of revenue. Keep revenue and rate private." };

export default function Startups() {
  return (
    <>
      <PageHead label="For startups" title="Repay a share of revenue. Keep the numbers private." lead="An advance with no equity and no fixed instalment. Each month you prove what you owe." />

      <Section label="A facility" first>
        <p>An underwriter opens one facility per startup. These are the terms of the two facilities in the reference run.</p>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Term</th><th>Startup A</th><th>Startup B</th><th>Visible on-chain</th></tr></thead>
            <tbody>
              <tr><th scope="row">Advance</th><td className="tn">20,000</td><td className="tn">20,000</td><td>Yes</td></tr>
              <tr><th scope="row">Repayment cap</th><td className="tn">1.15x, 23,000</td><td className="tn">1.15x, 23,000</td><td>Yes</td></tr>
              <tr><th scope="row">Share of monthly revenue</th><td className="tn">8%</td><td className="tn">10%</td><td>No, only a commitment</td></tr>
              <tr><th scope="row">Covenant, minimum revenue</th><td className="tn">50,000</td><td className="tn">30,000</td><td>Yes</td></tr>
              <tr><th scope="row">Period and grace</th><td className="tn">1 hour, 1 hour</td><td className="tn">20 s, 10 s</td><td>Yes</td></tr>
            </tbody>
          </table>
        </div>
        <p className="note">Periods are compressed so the demo finishes in minutes. A real period is a month. The rates are shown here because they are the demo's inputs; on-chain only the commitment is visible. Amounts in tEURC.</p>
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
