import { Action, Figure, Section, Symbol } from "./components";
import { REPO, ref } from "@/data/run";

export default function Home() {
  return (
    <>
      <div className="hero">
        <div>
          <div className="label" style={{ marginBottom: 24 }}>Revenue-based financing / Stellar</div>
          <h1>Capital is the nerve of war.</h1>
          <p className="lead soft">Revenue-based financing for European startups. Repaid pro rata. Proven in zero-knowledge.</p>
          <div className="actions">
            <Action href="#how">How it works</Action>
            <Action href="/proof">Read the proof</Action>
            <Action href="/contracts">View contracts</Action>
          </div>
        </div>
        <div className="hero-panel" role="img" aria-label="Blue gradient with the Nerve Protocol mark"><Symbol /></div>
      </div>

      <div className="facts">
        <div><div className="label">Network</div><div className="v">Stellar testnet</div></div>
        <div><div className="label">Revenue oracle</div><div className="v">Mocked</div></div>
        <div><div className="label">Token</div><div className="v">tEURC, a test token</div></div>
        <div><div className="label">Audit</div><div className="v">None</div></div>
      </div>

      <Section label="Reference run">
        <div className="figures">
          <Figure label="Senior return" value={ref.senior.ret} unit={`${ref.senior.in} in, ${ref.senior.out} out`} />
          <Figure label="Junior return" value={ref.junior.ret} unit={`${ref.junior.in} in, ${ref.junior.out} out`} loss />
          <Figure label="Proof size" value="8,768" unit="bytes, one UltraHonk proof" />
          <Figure label="One repayment" value="119" unit="million CPU instructions, simulated" />
        </div>
        <p className="note">Run on {ref.date}. Startup A repaid its full cap. Startup B defaulted. Junior took the whole {ref.loss} loss. Amounts in tEURC.</p>
      </Section>

      <Section label="The model">
        <h2>Pay back a share of revenue.</h2>
        <p>A startup with recurring revenue borrows an advance. It repays a fixed percentage of each month&apos;s revenue until it reaches a cap, here 1.15 times the advance. No equity, no fixed instalment.</p>
        <p>The loan is funded by a pool with two tranches. Senior is paid first and earns less. Junior takes losses first and earns the rest.</p>
      </Section>

      <Section label="How it works">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="diagramwrap"><img className="diagram" src="/how-it-works.svg" alt="Lenders deposit into a pool with a Senior and a Junior tranche. The pool advances funds to a facility, which pays a startup. The startup repays with a zero-knowledge proof checked by a verifier. A mocked oracle signs revenue." /></div>
        <ol className="steps" style={{ marginTop: 24 }}>
          <li><span className="k">01</span><span>Lenders deposit tEURC into Senior or Junior.</span></li>
          <li><span className="k">02</span><span>An underwriter opens a facility: advance, cap, revenue covenant, private rate.</span></li>
          <li><span className="k">03</span><span>Each month the startup proves its revenue in zero knowledge and repays its share.</span></li>
          <li><span className="k">04</span><span>The pool pays Senior first, then Junior.</span></li>
          <li><span className="k">05</span><span>Past the grace period, the underwriter declares a default. Junior takes the loss first.</span></li>
        </ol>
        <Action href="/lenders">For lenders</Action>
        {"  "}
        <Action href="/startups">For startups</Action>
      </Section>

      <Section label="Two tranches">
        <div className="tablewrap">
          <table>
            <thead><tr><th></th><th>Senior</th><th>Junior</th></tr></thead>
            <tbody>
              <tr><th scope="row">Share of each advance</th><td className="tn">70%</td><td className="tn">30%</td></tr>
              <tr><th scope="row">Paid</th><td>First</td><td>After Senior</td></tr>
              <tr><th scope="row">Owed</th><td>Its funded part plus a 5% coupon</td><td>The rest of the cap</td></tr>
              <tr><th scope="row">Loses</th><td>After Junior is gone</td><td>First</td></tr>
              <tr><th scope="row">Reference run</th><td className="tn">{ref.senior.ret}</td><td className="tn loss">{ref.junior.ret}</td></tr>
            </tbody>
          </table>
        </div>
      </Section>

      <Section label="Why this design">
        <div className="cols">
          <div>
            <h3>On-chain</h3>
            <p>The waterfall, the loss order and the share accounting are public and deterministic. A lender can read the rules the money follows.</p>
          </div>
          <div>
            <h3>Zero-knowledge</h3>
            <p>Monthly revenue and the negotiated rate are sensitive. A proof shows the repayment is correct without publishing either.</p>
            <Action href="/proof">Read the proof</Action>
          </div>
        </div>
      </Section>

      <Section label="Run it">
        <p>One command creates test accounts, deploys the contracts to Stellar testnet and plays the whole scenario, ending with a link per transaction. About three minutes.</p>
        <pre>npm ci &amp;&amp; npm run demo</pre>
        <Action href={REPO} external>View on GitHub</Action>
      </Section>
    </>
  );
}
