import type { Metadata } from "next";
import { Action, PageHead, Section } from "../components";
import { REPO, contractUrl, ref } from "@/data/run";

export const metadata: Metadata = { title: "Contracts", description: "Contract IDs on Stellar testnet." };

export default function Contracts() {
  const rows: [string, string][] = [
    ["revenue_verifier", ref.contracts.revenue_verifier],
    ["pool", ref.contracts.pool],
    ["facility", ref.contracts.facility],
    ["registry", ref.contracts.registry],
    ["mailbox (Startup A)", ref.contracts.mailbox],
    ["tUSDC (SAC)", ref.contracts.tUSDC],
  ];
  return (
    <>
      <PageHead title="Contracts." lead={`Deployed on Stellar testnet, ${ref.date}.`} />

      <Section label="Contracts" first>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Name</th><th>ID</th><th></th></tr></thead>
            <tbody>{rows.map(([n, id]) => (
              <tr key={n}><td>{n}</td><td className="mono">{id}</td><td><Action href={contractUrl(id)} external>Explorer</Action></td></tr>
            ))}</tbody>
          </table>
        </div>
        <p className="note">tUSDC issuer: <span className="mono">{ref.issuer}</span>. Each <code>npm run demo</code> deploys a fresh set and overwrites <code>deployments/testnet.json</code>. The IDs above are the committed reference run.</p>
      </Section>

      <Section label="Reproduce">
        <p>Prerequisites: Node.js 20 or later, git, curl, internet access. Rust is not needed.</p>
        <pre>git clone {REPO}.git{"\n"}cd nerve-protocol{"\n"}npm ci &amp;&amp; npm run demo</pre>
        <Action href={REPO} external>View on GitHub</Action>
      </Section>
    </>
  );
}
