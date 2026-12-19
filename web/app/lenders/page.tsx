import type { Metadata } from "next";
import { Action, PageHead, Section } from "../components";
import { REPO, ref } from "@/data/run";

export const metadata: Metadata = { title: "Lenders", description: "Senior is paid first. Junior earns more and takes losses first." };

export default function Lenders() {
  return (
    <>
      <PageHead label="For lenders" title="Senior is paid first. Junior earns more." lead="Two tranches fund every advance. You choose where you sit in the waterfall." />

      <Section label="Tranches" first>
        <div className="tablewrap">
          <table>
            <thead><tr><th></th><th>Senior</th><th>Junior</th></tr></thead>
            <tbody>
              <tr><th scope="row">Funds</th><td className="tn">70% of each advance</td><td className="tn">30% of each advance</td></tr>
              <tr><th scope="row">Receives repayments</th><td>First</td><td>Once Senior is whole</td></tr>
              <tr><th scope="row">Owed</th><td>Funded part plus 5% coupon</td><td>The rest of the cap</td></tr>
              <tr><th scope="row">Absorbs losses</th><td>Last</td><td>First</td></tr>
              <tr><th scope="row">Reference run</th><td className="tn">{ref.senior.ret}</td><td className="tn loss">{ref.junior.ret}</td></tr>
            </tbody>
          </table>
        </div>
      </Section>

      <Section label="Waterfall">
        <h2>Each repayment fills Senior first.</h2>
        <p>Inside a tranche, principal comes back before income. Income lifts the tranche&apos;s NAV. A default writes principal off against Junior, then Senior. After every operation, <code>NAV_senior + NAV_junior = cash + outstanding principal</code> holds. It is tested.</p>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Event</th><th className="num">Paid</th><th className="num">Senior NAV</th><th className="num">Junior NAV</th></tr></thead>
            <tbody>
              <tr><td>202601, startup A repays</td><td className="num">8,000.00</td><td className="num">+0.00</td><td className="num">+0.00</td></tr>
              <tr><td>202601, startup B repays</td><td className="num">6,000.00</td><td className="num">+0.00</td><td className="num">+0.00</td></tr>
              <tr><td>202602, startup A repays</td><td className="num">9,600.00</td><td className="num">+700.00</td><td className="num">+0.00</td></tr>
              <tr><td>202603, startup A repays the remainder</td><td className="num">5,400.00</td><td className="num">+0.00</td><td className="num">+2,300.00</td></tr>
              <tr><td><span className="state defaulted">Defaulted</span> startup B</td><td className="num">0.00</td><td className="num">0.00</td><td className="num loss">&minus;14,000.00</td></tr>
            </tbody>
          </table>
        </div>
        <p className="note">From the reference run on {ref.date}, amounts in tEURC. Senior deposited {ref.senior.in} and redeemed {ref.senior.out}. Junior deposited {ref.junior.in} and redeemed {ref.junior.out}. Senior&apos;s coupon is 5% of the 14,000 it funded for startup A. Startup B never paid enough for Senior to earn one.</p>
      </Section>

      <Section label="Limits">
        <ul>
          <li>Withdrawals are limited by pool cash. Funds lent out cannot leave until repaid.</li>
          <li>A fully written-off tranche is worth 0 and refuses deposits.</li>
          <li>A compromised oracle key can attest any revenue. The proof shows the data is signed, not that it is true.</li>
          <li>The underwriter opens facilities and declares defaults. There is no governance and no timelock.</li>
          <li>Testnet only. The code is unaudited.</li>
        </ul>
        <Action href="/status">Real, mocked, out of scope</Action>
        {"  "}
        <Action href={REPO} external>Run the demo</Action>
      </Section>
    </>
  );
}
