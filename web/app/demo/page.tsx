import type { Metadata } from "next";
import { Action, PageHead, Section } from "../components";
import { steps, recordedOn } from "@/data/demo";
import { REPO } from "@/data/run";
import { Replay } from "./replay";

export const metadata: Metadata = { title: "Demo", description: "A full financing cycle on Stellar testnet, step by step, with a link to every transaction." };

const attacks: [string, string][] = [
  ["Replay a month-2 proof for the same period", "facility: StalePeriod"],
  ["Reuse a month-2 proof for a new period", "verifier: InvalidProof"],
  ["Forge a proof, one flipped bit", "verifier: InvalidProof"],
  ["Valid proof, under-declared amount due", "verifier: InvalidProof"],
  ["Covenant breach, revenue below the minimum", "circuit: no proof can be generated"],
  ["Declare a default inside the grace window", "facility: NotInDefault"],
  ["Repay on a closed facility", "facility: NotActive"],
];

export default function Demo() {
  return (
    <>
      <PageHead title="A full cycle, on Stellar." lead="Lenders fund the pool, a startup repays with zero-knowledge proofs, another one defaults. Every step below is a real transaction." />

      <Section label="The run" first>
        <p className="note">This is a recording of a run on Stellar testnet, made on {recordedOn}. It is not executed in your browser: a run takes about three minutes and needs a prover and test keys. Each link opens the transaction on the explorer. To run it yourself: <code>npm ci &amp;&amp; npm run demo</code>.</p>
        <Replay steps={steps} />
      </Section>

      <Section label="Attacks refused">
        <p>During the same run, seven attacks are simulated. The network refuses each one. These are simulations, so they have no transaction to link.</p>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Attack</th><th>Refused by</th></tr></thead>
            <tbody>{attacks.map(([a, b]) => (<tr key={a}><td>{a}</td><td>{b}</td></tr>))}</tbody>
          </table>
        </div>
        <Action href={REPO}>Run it yourself</Action>
      </Section>
    </>
  );
}
