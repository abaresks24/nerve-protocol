import type { Metadata } from "next";
import { Action, PageHead, Section } from "../components";
import { REPO } from "@/data/run";

export const metadata: Metadata = { title: "Status", description: "What is real, what is mocked and what is out of scope." };

export default function Status() {
  return (
    <>
      <PageHead title="Testnet. Oracle mocked. No audit." lead="What works today, what is simulated and what does not exist yet." />

      <Section label="Real" first>
        <p>Verified on Stellar testnet.</p>
        <ul>
          <li>Five contracts: pool, facility, revenue verifier, document registry, revenue mailbox.</li>
          <li>On-chain UltraHonk zero-knowledge verification of each monthly proof.</li>
          <li>Anti-replay by nullifier.</li>
          <li>The two-tranche waterfall and the write-down.</li>
          <li>Share and NAV accounting.</li>
          <li>Default after a grace period.</li>
          <li>Seven attacks refused.</li>
        </ul>
      </Section>

      <Section label="Documents and audit">
        <ul>
          <li>The registry stores hashes of off-chain documents, auditor verdicts, and figures published with the borrower&apos;s signature.</li>
          <li>The two documents in the demo are samples written for it. The auditor is a test account.</li>
          <li>Registered and attested does not mean true. The registry makes the servicer&apos;s claims checkable. It does not check them.</li>
        </ul>
      </Section>

      <Section label="Mailbox">
        <ul>
          <li>The mailbox is the borrower&apos;s receiving address. It repays the pool first, then pays the rest out.</li>
          <li>The payout goes to a test account that stands in for a Stellar anchor. No real bank transfer happens.</li>
          <li>A real payout needs an anchor&apos;s USD withdrawal flow, KYB and a bank account. None of it is built.</li>
        </ul>
      </Section>

      <Section label="Confidential amounts">
        <ul>
          <li>An optional script wraps tUSDC in OpenZeppelin&apos;s confidential token and runs a private transfer between two lenders on testnet.</li>
          <li>That token is a developer preview. Its verifier accepts only non-zero-knowledge proofs today, so amounts are not guaranteed to stay hidden.</li>
          <li>It is not connected to the pool or the facilities: the waterfall computes on plain amounts.</li>
        </ul>
      </Section>

      <Section label="Mocked">
        <ul>
          <li><strong>Revenue oracle.</strong> A local script holds a secp256k1 key and signs whatever revenue it is given. No Stripe, no bank, no accounting integration.</li>
          <li><strong>tUSDC.</strong> A Stellar asset issued by a throwaway test account. It is not Circle&apos;s USDC: the demo issues its own test asset so it can mint balances without a faucet.</li>
          <li><strong>People.</strong> The underwriter is an admin account. Startups and lenders are friendbot accounts. No identity.</li>
          <li><strong>Time.</strong> One startup runs a 20 second period so a default fits in a demo.</li>
        </ul>
      </Section>

      <Section label="Not built yet">
        <ul>
          <li>Legal framework: SPV, assignment of receivables, enforcement.</li>
          <li>KYC and AML. Credit scoring.</li>
          <li>An audit of any of this code.</li>
          <li>Mainnet.</li>
          <li>Multiple oracles and key rotation.</li>
          <li>Upgradeable contracts.</li>
          <li>Pro-rata or queued withdrawals when cash is lent out.</li>
        </ul>
        <p>There are no investors, partners or users.</p>
      </Section>

      <Section label="Security notes">
        <ul>
          <li><strong>Privacy scope.</strong> The amount repaid is public. Only revenue and rate are hidden. Knowing the rate recovers revenue.</li>
          <li><strong>Young verifier.</strong> Third-party code, zero-knowledge path unaudited, pinned to commit <code>9b10d9f9</code>.</li>
          <li><strong>Toolchain.</strong> Verification keys validate only with <code>nargo 1.0.0</code> and <code>bb 6.1.0</code>.</li>
          <li><strong>Oracle trust.</strong> A compromised key can attest any revenue.</li>
          <li><strong>Numeric limit.</strong> Revenue is capped at 2<sup>48</sup> base units per period, about 28.1 M tUSDC.</li>
          <li><strong>Admin power.</strong> The underwriter can open any facility and declare default after grace.</li>
        </ul>
        <Action href={`${REPO}#security-notes`} external>Full security notes</Action>
      </Section>
    </>
  );
}
