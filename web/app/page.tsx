import { Action, MeltedSymbol, Tranches } from "./components";

const steps = [
  ["Deposit", "Lenders deposit USD into Senior or Junior. The pool funds advances to vetted fintechs."],
  ["Repay with revenue", "Each month the fintech repays a share of its revenue, up to a fixed cap. A zero-knowledge proof shows the amount is right without revealing revenue or rate."],
  ["Get paid in order", "Repayments go to Senior first, then Junior. Losses go the other way: Junior absorbs them first."],
];

const trust = [
  ["Rules in the contract", "The waterfall, the loss order and the share accounting are public and deterministic."],
  ["Private revenue", "Revenue and the negotiated rate stay off-chain. Every repayment is checked by a verifier contract before money moves."],
  ["Documents you can check", "Agreements and reports are anchored by hash, validated by an auditor, and published only with the borrower's signature."],
];

export default function Home() {
  return (
    <>
      <div className="hero">
        <div>
          <h1>Capital is the nerve of war.</h1>
          <p className="lead">Revenue-based financing for fintechs worldwide. Lend in USD, earn from real revenue, repaid pro rata.</p>
          <div className="actions">
            <Action href="/demo" variant="primary">Watch the demo</Action>
            <Action href="/lenders" variant="secondary">Earn</Action>
            <Action href="/startups" variant="secondary">Borrow</Action>
          </div>
        </div>
        <div className="hero-panel"><MeltedSymbol /></div>
      </div>

      <section className="section first">
        <h2>Two tranches</h2>
        <Tranches />
      </section>

      <section className="section">
        <h2>How it works</h2>
        <div className="grid3">
          {steps.map(([t, d], i) => (
            <div key={t} className="item"><span className="num">{i + 1}</span><h3>{t}</h3><p>{d}</p></div>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Built to be checked</h2>
        <div className="grid3">
          {trust.map(([t, d]) => (
            <div key={t} className="item"><h3>{t}</h3><p>{d}</p></div>
          ))}
        </div>
        <div className="actions"><Action href="/proof">How the proof works</Action></div>
      </section>
    </>
  );
}
