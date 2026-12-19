import type { Metadata } from "next";
import { Action, PageHead, Section } from "../components";
import { EXPLORER, REPO, contractUrl, ref, short } from "@/data/run";

export const metadata: Metadata = { title: "Contracts", description: "Contract IDs and transaction hashes from the reference run on Stellar testnet." };

export default function Contracts() {
  const rows: [string, string][] = [
    ["revenue_verifier", ref.contracts.revenue_verifier],
    ["pool", ref.contracts.pool],
    ["facility", ref.contracts.facility],
    ["tEURC (SAC)", ref.contracts.tEURC],
  ];
  return (
    <>
      <PageHead label="On-chain" title="Contracts and transactions." lead={`Reference run, ${ref.date}, Stellar testnet.`} />

      <Section label="Contracts" first>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Name</th><th>ID</th><th></th></tr></thead>
            <tbody>{rows.map(([n, id]) => (
              <tr key={n}><td>{n}</td><td className="mono">{id}</td><td><Action href={contractUrl(id)} external>View on explorer</Action></td></tr>
            ))}</tbody>
          </table>
        </div>
        <p className="note">tEURC issuer: <span className="mono">{ref.issuer}</span>. Each <code>npm run demo</code> deploys a fresh set and overwrites <code>deployments/testnet.json</code>. The IDs above are the committed reference run.</p>
      </Section>

      <Section label="Transactions">
        <p>All {ref.transactions.length} transactions of the reference run, in order.</p>
        <div className="tablewrap">
          <table>
            <thead><tr><th className="num">#</th><th>Step</th><th>Hash</th><th></th></tr></thead>
            <tbody>{ref.transactions.map((t, i) => (
              <tr key={t.hash}><td className="num">{String(i + 1).padStart(2, "0")}</td><td>{t.label}</td><td className="mono">{short(t.hash)}</td><td><Action href={`${EXPLORER}/tx/${t.hash}`} external>View on explorer</Action></td></tr>
            ))}</tbody>
          </table>
        </div>
      </Section>

      <Section label="Reproduce">
        <p>Prerequisites: Node.js 20 or later, git, curl, internet access. Rust is not needed.</p>
        <pre>git clone {REPO}.git{"\n"}cd nerve-protocol{"\n"}npm ci &amp;&amp; npm run demo</pre>
        <Action href={REPO} external>View on GitHub</Action>
      </Section>
    </>
  );
}
