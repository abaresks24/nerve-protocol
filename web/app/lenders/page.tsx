import type { Metadata } from "next";
import { Action, PageHead, Section, Tranches } from "../components";
import { REPO } from "@/data/run";

export const metadata: Metadata = { title: "Lenders", description: "Senior is paid first. Junior earns more and takes losses first." };

export default function Lenders() {
  return (
    <>
      <PageHead label="For lenders" title="Senior is paid first. Junior earns more." lead="Two tranches fund every advance. You choose where you sit in the waterfall." />

      <Section label="Tranches" first>
        <Tranches />
      </Section>

      <Section label="Waterfall">
        <h2>Each repayment fills Senior first.</h2>
        <p>Inside a tranche, principal comes back before income. Income lifts the tranche&apos;s NAV. A default writes principal off against Junior, then Senior. After every operation, <code>NAV_senior + NAV_junior = cash + outstanding principal</code> holds. It is tested.</p>
      </Section>

      <Section label="Checking a borrower">
        <p>You do not see a borrower&apos;s documents. You see what can be checked without them.</p>
        <ul>
          <li>The hash of each agreement and report, with its date. If a document changes, its hash no longer matches.</li>
          <li>Auditor verdicts on each document. One verdict per auditor. A single rejection blocks validation.</li>
          <li>Figures the borrower chose to publish. A figure needs the signatures of the servicer and the borrower, and the borrower can withdraw it from the current state.</li>
          <li>Every repayment, with its zero-knowledge proof.</li>
        </ul>
        <p className="note">Registered and attested does not mean true. The servicer picks the borrowers and holds the legal agreements off-chain. Nothing on-chain enforces recovery.</p>
        <Action href="/status">What is real, mocked, out of scope</Action>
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
