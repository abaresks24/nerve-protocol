import { Action, Figure, MeltedSymbol, Section, Tranches } from "./components";
import { REPO, ref } from "@/data/run";

export default function Home() {
  return (
    <>
      <div className="hero">
        <div>
          <div className="label" style={{ marginBottom: 24 }}>Revenue-based financing / Stellar testnet</div>
          <h1>Capital is the nerve of war.</h1>
          <p className="lead soft">Revenue-based financing for fintechs worldwide. Repaid pro rata. Proven in zero-knowledge.</p>
          <div className="actions">
            <Action href="#how">How it works</Action>
            <Action href="/proof">Read the proof</Action>
            <Action href="/contracts">View contracts</Action>
          </div>
        </div>
        <div className="hero-panel"><MeltedSymbol /></div>
      </div>

      <Section label="Measured">
        <div className="figures">
          <Figure label="Proof size" value="8,768" unit="bytes, one UltraHonk proof" />
          <Figure label="Verification key" value="1,888" unit="bytes, stored at deployment" />
          <Figure label="Proving time" value="0.3" unit="seconds, on a laptop" />
          <Figure label="One repayment" value="119" unit="million CPU instructions, simulated" />
        </div>
        <p className="note">Measured on Stellar testnet with the test scenario in the repository. These are costs, not performance. CPU is simulated, not billed.</p>
      </Section>

      <Section label="The model">
        <h2>Pay back a share of revenue.</h2>
        <p>A fintech with recurring revenue borrows an advance, in USD. It repays a fixed percentage of each month&apos;s revenue until it reaches a cap, here 1.15 times the advance. No equity, no fixed instalment.</p>
        <p>The loan is funded by a pool with two tranches. Senior is paid first and earns less. Junior takes losses first and earns the rest.</p>
      </Section>

      <Section label="How it works">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="diagramwrap"><img className="diagram" src="/how-it-works.svg" alt="Lenders deposit into a pool with a Senior and a Junior tranche. The pool advances funds to a facility, which pays a startup. The startup repays with a zero-knowledge proof checked by a verifier. A mocked oracle signs revenue." /></div>
        <ol className="steps" style={{ marginTop: 24 }}>
          <li><span className="k">01</span><span>Lenders deposit tUSDC into Senior or Junior.</span></li>
          <li><span className="k">02</span><span>An underwriter opens a facility: advance, cap, revenue covenant, private rate.</span></li>
          <li><span className="k">03</span><span>Each month the startup proves its revenue in zero knowledge and repays its share.</span></li>
          <li><span className="k">04</span><span>The pool pays Senior first, then Junior.</span></li>
          <li><span className="k">05</span><span>Past the grace period, the underwriter declares a default. Junior takes the loss first.</span></li>
        </ol>
        <Action href="/lenders">For lenders</Action>
        {"  "}
        <Action href="/startups">For fintechs</Action>
      </Section>

      <Section label="Two tranches">
        <Tranches />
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
