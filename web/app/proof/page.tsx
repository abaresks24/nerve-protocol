import type { Metadata } from "next";
import { Action, Figure, PageHead, Section } from "../components";
import { REPO } from "@/data/run";

export const metadata: Metadata = { title: "Proof", description: "A zero-knowledge proof checks each repayment without revealing revenue or rate." };

const attacks: [string, string][] = [
  ["Replay a month-2 proof for the same period", "facility: StalePeriod"],
  ["Reuse a month-2 proof for a new period", "verifier: InvalidProof"],
  ["Forge a proof, one flipped bit", "verifier: InvalidProof"],
  ["Valid proof, under-declared amount due", "verifier: InvalidProof"],
  ["Covenant breach, revenue below the minimum", "circuit: no proof can be generated"],
  ["Declare a default inside the grace window", "facility: NotInDefault"],
  ["Repay on a closed facility", "facility: NotActive"],
];

export default function Proof() {
  return (
    <>
      <PageHead label="Zero-knowledge" title="Revenue stays private. The check does not." lead="Each repayment carries a proof. A Soroban contract verifies it before any money moves." />

      <Section label="Measured" first>
        <div className="figures">
          <Figure label="Proof size" value="8,768" unit="bytes, fits in one transaction" />
          <Figure label="Verification key" value="1,888" unit="bytes, stored at deployment" />
          <Figure label="Proving time" value="0.3" unit="seconds, on a laptop" />
          <Figure label="One repayment" value="119" unit="million CPU instructions, simulated" />
        </div>
        <p className="note">Proof, key and CPU figures are measured on testnet with the repository's test scenario. Proving time is the demo&apos;s own timer. CPU is simulated, not billed. In the Rust test environment, verification alone costs about 78 M.</p>
      </Section>

      <Section label="What it proves">
        <ol className="steps">
          <li><span className="k">01</span><span>Revenue carries a valid ECDSA secp256k1 signature from the oracle, over the startup, the period and the revenue. The oracle key is bound to a public hash.</span></li>
          <li><span className="k">02</span><span>The amount due equals <code>floor(revenue × rate / 10000)</code>. The rate is private and opens a public commitment.</span></li>
          <li><span className="k">03</span><span>Covenant: revenue is at least the agreed minimum.</span></li>
        </ol>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Private inputs</th><th>Public inputs</th></tr></thead>
            <tbody>
              <tr><td>Revenue<br />Rate in basis points<br />Commitment salt<br />Oracle signature and key</td><td>Startup id<br />Period<br />Oracle key hash<br />Rate commitment<br />Minimum revenue<br />Amount due</td></tr>
            </tbody>
          </table>
        </div>
        <p className="note">Noir 1.0.0, UltraHonk with the zero-knowledge flavour, Barretenberg 6.1.0. Verification keys only work with that exact pair.</p>
      </Section>

      <Section label="Attacks refused">
        <p>Seven attempts, all refused by the contracts in the test scenario.</p>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Attempt</th><th>Refused by</th></tr></thead>
            <tbody>{attacks.map(([a, b]) => <tr key={a}><td>{a}</td><td className="mono">{b}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="note">A proof is not an authorization. The verifier does not bind a proof to a caller, and proof bytes are not unique. Replays are stopped by a nullifier on the startup and period, and by a strictly increasing period.</p>
      </Section>

      <Section label="Caveats">
        <ul>
          <li>The on-chain verifier is Nethermind&apos;s <code>rs-soroban-ultrahonk</code>. Its zero-knowledge flavour was merged on 2026-12-18. The published crate is non-ZK, so this project pins a git commit.</li>
          <li>I found no audit of that zero-knowledge path. Treat the privacy guarantee as unaudited.</li>
          <li>The oracle is a local script that signs whatever revenue the demo gives it.</li>
        </ul>
        <Action href="/status">Real, mocked, out of scope</Action>
        {"  "}
        <Action href={`${REPO}/tree/main/circuits/revenue`} external>View the circuit</Action>
      </Section>
    </>
  );
}
