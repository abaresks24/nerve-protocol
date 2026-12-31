<img src="brand/og/readme-banner.png" alt="Nerve Protocol" width="100%">

# Capital is the nerve of war.

Revenue-based financing for fintechs worldwide. Repaid pro rata. Proven in zero-knowledge.

[\[How to run\]](#how-to-run) &nbsp; [\[Contracts on testnet\]](#contracts-on-testnet) &nbsp; [\[Real, mocked, out of scope\]](#real-mocked-out-of-scope) &nbsp; [\[Security notes\]](#security-notes)

The line plays on a French saying, « l'argent est le nerf de la guerre »: wars go to whoever holds the money. Fintechs are the same, and so is the name. Nerve Protocol was called Flowline while it was built; package and crate names still carry that prefix.

This is a hackathon project for Stellar Hacks: Full Orbit. It runs on **Stellar testnet**. The revenue oracle is **mocked**. Loans are made, repaid and accounted in USD only; the market is fintechs anywhere in the world. The stablecoin is a test token, **`tUSDC`, not Circle's USDC**. There are no partners, no investors and no users.

| PROOF SIZE | VERIFICATION KEY | ONE REPAYMENT |
|---:|---:|---:|
| **8,768 B** | **1,888 B** | **119 M CPU** |

Figures are measured on testnet with the test scenario below. They are costs, not yields. CPU is the simulated cost of one repayment transaction: proof verification, waterfall and token transfers.

## How it works

<img src="brand/diagrams/how-it-works.svg" alt="Lenders deposit into a pool with a Senior and a Junior tranche. The pool advances funds to a facility, which pays a startup. The startup repays with a zero-knowledge proof checked by a verifier. A mocked oracle signs revenue." width="100%">

- Lenders deposit into one of two tranches. **Junior** takes losses first and earns the residual. **Senior** is paid first and earns less.
- An **underwriter** opens a **facility** for a startup: an advance, a repayment cap (1.15x here), a public revenue covenant, and a revenue-share rate that stays private.
- Each month the startup proves its revenue in zero knowledge and repays its share. The pool pays Senior first, then Junior.
- Past the grace period the underwriter declares a default. The loss hits Junior first, then Senior.

Startups get non-dilutive financing repaid as a share of revenue, a model Silvr and Karmen offer off-chain. They are comparables only: no affiliation, no data from them is used. Lenders choose a protected Senior or a first-loss Junior. Underwriters get a public ledger of advances, repayments and losses.

### Why on-chain, why zero-knowledge

- **On-chain.** The waterfall, the loss order and the share accounting are public and deterministic. Lenders can read the rules their money follows.
- **Zero-knowledge.** Monthly revenue and the negotiated rate are sensitive. The proof shows the oracle attested this revenue, the amount repaid equals the agreed share of it, and the covenant holds. It publishes neither revenue nor rate.

### What the circuit proves

1. `revenue` carries a valid ECDSA secp256k1 signature from the oracle over `sha256(startup_id ‖ period ‖ revenue)`. The oracle key is bound to the public `oracle_key_hash` (Poseidon2).
2. `amount_due == floor(revenue * rate_bps / 10000)`. `rate_bps` is private and opens the public `rate_commitment = Poseidon2(rate_bps, salt)`. `rate_bps <= 10000`, `revenue < 2^48`.
3. Covenant: `revenue >= min_revenue`.

Private inputs: revenue, rate, salt, signature. Public inputs: `startup_id`, `period`, `oracle_key_hash`, `rate_commitment`, `min_revenue`, `amount_due`. UltraHonk ZK proof, `bb` 6.1.0, Keccak transcript.

### Waterfall

Rounding is floor, in the pool's favour.

- Senior funds 70% of each advance (`senior_funding_bps`) and is owed that part plus a 5% coupon (`senior_coupon_bps`). Junior is owed the rest of the cap.
- Each repayment fills Senior's remaining entitlement first, then Junior. Inside a tranche, principal comes back first and the excess is income to its NAV.
- On default, unrecovered principal is a loss applied to Junior NAV, then Senior NAV.
- Invariant tested after every operation: `NAV_senior + NAV_junior = cash + outstanding principal`.

| Component | Path | Role |
|---|---|---|
| `pool` | `contracts/pool` | tranches, shares, NAV, waterfall, write-down |
| `facility` | `contracts/facility` | Active, then Repaid or Defaulted. Grace period, default declaration |
| `revenue_verifier` | `contracts/revenue_verifier` | verifies the proof, burns the `(startup_id, period)` nullifier |
| `mailbox` | `contracts/mailbox` | the borrower's receiving address: repays the pool first, pays the rest out to an anchor |
| `registry` | `contracts/registry` | document hashes, auditor verdicts, figures published with the borrower's signature |
| circuit | `circuits/revenue` | the three statements above, in Noir |
| tooling | `scripts/`, `demo/` | pinned toolchain, mock oracle, proving, deployment, demo |

## How to run

Prerequisites: Node.js 20 or later, `git`, `curl`, internet access. Rust is not needed: compiled WASM is committed.

```bash
npm ci && npm run demo
```

It takes 2.5 to 4 minutes. It funds test accounts through friendbot, wraps `tUSDC`, deploys the contracts, plays the scenario and prints one stellar.expert link per transaction. Proofs are generated live, about 0.3 s each. `nargo` and `bb` are downloaded and sha256-checked on first use. Test keys are generated into `./keys` and git-ignored. Environment variables: [AGENTS.md](AGENTS.md).

The scenario:

1. Fund accounts, wrap the `tUSDC` test asset.
2. Deploy verifier (with the circuit's verification key), pool, facility, document registry.
3. Senior lender deposits 70,000. Junior lender deposits 30,000.
4. Register two sample document hashes, an auditor validates one, a figure is published with the borrower's signature, and publishing without it is refused.
5. Open facility A (healthy SaaS, through its mailbox) and B (will default). Each: 20,000 advance, 23,000 cap. A's advance lands in its mailbox and goes out to a simulated anchor.
6. Three months: oracle (mock), ZK proof, repayment verified on-chain, waterfall. A's receipts go to its mailbox, which repays the pool first and pays the rest out.
7. B goes silent. Grace expires. Default declared. Junior absorbs the loss.
8. Seven attacks, all refused: replayed proof, proof reused for another period, one flipped bit, under-declared amount, covenant breach (the circuit cannot produce a proof), early default declaration, repayment on a closed facility.
9. Lenders redeem.

The scenario exists to exercise the contracts. Its amounts are test inputs, not yield or performance data, and nothing in it is shown as a track record.

Circle's testnet USDC: `USDC=circle npm run demo`. It uses Circle's issuer (`GBBD47IF…LFLA5`) and divides every scenario amount by 10,000, because Circle's faucet gives 10 USDC per address per 24 hours. The demo lists the four addresses to fund at https://faucet.circle.com and stops until they hold enough. The default run keeps `tUSDC` so it needs no manual step. The Circle path is verified up to the balance check; the amounts are verified with `DEMO_SMALL=1` (tUSDC at the same small amounts) through month 3 and the attacks, and I have not run it end to end with real USDC.

Other commands: `npm run test:all` (typecheck, TS tests, circuit tests, Rust tests), `cargo test --workspace`, `npm run build:contracts`.

## Website

`web/` is a Next.js site in the same brand: home, app, lenders, startups, proof, status, contracts. `/app` connects a Freighter wallet on testnet and lets a lender add the tUSDC trustline, deposit into a tranche and withdraw, reading the pool live from the contract. To prepare a presenter wallet: `npm run fund -- G...` (test XLM, then 10,000 tUSDC once the trustline exists). The rest is static and reads the deployed contract IDs from `web/data/deployment.json` (refresh with `npm run sync-data` inside `web/`). There is no wallet and no live app: the site explains the protocol and lists the contracts. Tranche figures stay empty until there is real data.

```bash
cd web && npm ci && npm run dev
```

## Contracts on testnet

Deployment, 2026-12-31. Each `npm run demo` deploys a fresh set and overwrites `deployments/testnet.json`. The IDs below are the committed deployment.

| Contract | ID | |
|---|---|---|
| revenue_verifier | `CATRJMENMGPKOL3IUX3S56Q5HQ3YYXJV45JMCIZP4UGLNI72ILNZUDZX` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/contract/CATRJMENMGPKOL3IUX3S56Q5HQ3YYXJV45JMCIZP4UGLNI72ILNZUDZX) |
| pool | `CCNTXT235USTL2VTCEVKXHJ65J6YTQ7OTYQRHX4RV6QPZKSMU5MESSNA` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/contract/CCNTXT235USTL2VTCEVKXHJ65J6YTQ7OTYQRHX4RV6QPZKSMU5MESSNA) |
| facility | `CCT25L36M5Q4XSGVBXOLWULJV37EAT7IGINHBRIN5F7VW6GKG6FFU75O` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/contract/CCT25L36M5Q4XSGVBXOLWULJV37EAT7IGINHBRIN5F7VW6GKG6FFU75O) |
| registry | `CAWDKD3YTUDIWSOHKC4X5R4CPBMBX4KU7FVE6JYUHSXHTQ5TIA6PQN6O` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/contract/CAWDKD3YTUDIWSOHKC4X5R4CPBMBX4KU7FVE6JYUHSXHTQ5TIA6PQN6O) |
| mailbox (Startup A) | `CBCBAVFRRCWWZTWTGYB6C3ODFBPDJHNDMNPHFD2ECNMGT6YCMO67FRMY` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/contract/CBCBAVFRRCWWZTWTGYB6C3ODFBPDJHNDMNPHFD2ECNMGT6YCMO67FRMY) |
| tUSDC (SAC, issuer `GAKCB6X6…VSXJ`) | `CDGVPDVLCNCSAJR5374JMIRJ4H6AQNB6LRHZHV2JO7XZTJADLIMB3NXT` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/contract/CDGVPDVLCNCSAJR5374JMIRJ4H6AQNB6LRHZHV2JO7XZTJADLIMB3NXT) |

Measured: one repayment (UltraHonk ZK verification, waterfall, token transfers) simulates at about 119 M CPU instructions on Protocol 30. The 8,768-byte proof fits in one transaction. In the Rust test environment, verification alone costs about 78 M.

## Real, mocked, out of scope

**Real, verified on testnet.** The five contracts. On-chain UltraHonk ZK verification of the monthly proof. Nullifier anti-replay. The two-tranche waterfall and write-down. Share and NAV accounting. Grace-period default. The attacks above being refused.

**Confidential tUSDC (optional extra, `npm run confidential`).** A separate script wraps tUSDC in OpenZeppelin's `stellar-confidential` token (developer preview, shared testnet factory) and runs one lender through register, deposit, merge, private transfer and withdraw. Each proof is verified on-chain. Read the limits: the verifier OpenZeppelin ships today accepts only non-zero-knowledge proofs, so privacy is not guaranteed yet. It is not connected to the pool, the facilities or the mailbox, because the waterfall computes on plain amounts (`min()`, branches) and a contract cannot hold an encrypted balance it must compute on. It also adds the SDK `stellar-confidential-token-sdk` as a dev dependency. Verified on testnet on 2026-12-31 (one run).

**Mailbox.** `mailbox` is the borrower's receiving address and the `startup` of its facility. The advance lands there and is released once to a payout account. Each period, `settle` repays the facility with the proof, then sweeps the rest, so the pool is paid before the borrower. In the demo the payout account is a test account standing in for a Stellar anchor. A real payout needs an anchor's withdrawal flow (USD by ACH or wire), KYB, and a bank account for the borrower. None of that is built. The mailbox pays out to one fixed destination set at deployment.

**Documents and audit.** The registry stores SHA-256 hashes of off-chain documents, auditor verdicts, and figures published with the borrower's signature. The demo's two documents are samples written for it. They are not contracts or reports. The auditor is a test account, not a firm. The registry proves a document was registered and attested. It does not prove the document is true.

**Mocked.**
- **Revenue oracle.** A local script holds a secp256k1 key and signs whatever revenue the demo gives it. No Stripe, bank or accounting integration. The oracle key hash is fixed at verifier deployment.
- **`tUSDC`.** A classic Stellar asset wrapped as a Stellar Asset Contract, issued by a throwaway test account. It is not Circle's USDC: the demo issues its own test asset so it can mint balances without a faucet.
- **Underwriter** is an admin account. **Startups and lenders** are friendbot accounts. No identity.
- **Time.** Facility B uses a 20 s period and 10 s grace so the default happens during the demo. A real period would be about a month.

**Out of scope.** Legal framework (SPV, assignment of receivables, enforcement). KYC and AML. Credit scoring. An audit of any of this code. Mainnet. Borrower actions in the browser: the site's `/app` page covers the lender side only (connect, trustline, deposit, withdraw); opening a facility and repaying with a proof are run by `npm run demo`. Multiple oracles and key rotation. Upgradeability. Pro-rata or queued withdrawals when cash is lent out.

## Security notes

- **Privacy scope.** The repaid `amount_due` is public. Only revenue and rate are hidden. Since `amount_due = revenue × rate`, an observer who knows or guesses the rate recovers revenue, and the underwriter knows both. Month-to-month changes in `amount_due` also show revenue trends. This is selective hiding, not full confidentiality.
- **The ZK verifier is third-party and young.** The ZK flavour of Nethermind's `rs-soroban-ultrahonk` was merged to its `develop` branch on 2026-12-18. The published crate (0.1.1) is non-ZK only, so this repo pins git commit `9b10d9f9`. Stellar's developer docs state that an earlier revision of the non-ZK verifier was audited by OpenZeppelin. I did not review that report. I found no audit of the ZK path this project depends on. Treat it as not audited, and the privacy guarantee with it.
- **Toolchain pinning matters.** Verification keys validate only with the exact `nargo 1.0.0` and `bb 6.1.0` pair, installed by `scripts/install-toolchain.sh` with sha256 checks.
- **A proof is not an authorization.** The verifier does not bind a proof to a caller. Only the registered facility can call it, the facility requires the startup's auth, and replays are blocked by the `(startup_id, period)` nullifier and the strictly increasing period check. Proof bytes are not unique, so they are never the replay key.
- **Oracle trust.** A compromised oracle key can attest any revenue. The proof shows the data is signed, not that it is true.
- **Liquidity.** Withdrawals are limited by pool cash. Funds lent out cannot be withdrawn until repaid. A fully written-off tranche's shares are worth 0 and refuse new deposits.
- **Numeric limits.** Revenue is capped at 2^48 base units per period, about 28.1 M tUSDC at 7 decimals. Pool arithmetic is checked integer math. Rounding is floor and covered by an invariant test.
- **Admin power.** The underwriter can open any facility and declare default after grace. No governance, no timelock.

## Tests

| Suite | Count | Command |
|---|---:|---|
| Contracts, Rust: pool 11, facility 8, verifier 7 (real ZK proofs: valid, forged, replayed, truncated, wrong statement), registry 8, mailbox 5 | 39 | `cargo test --workspace` |
| Noir circuit accept and reject cases | 14 | `npm run circuit:test` |
| TypeScript, oracle | 4 | `npm test` |

`cargo fmt --check` and `cargo clippy --workspace --all-targets -- -D warnings` are clean. `npm run lint` is a strict TypeScript typecheck. A GitHub Actions workflow runs fmt, clippy, the Rust tests, the typecheck, the TS tests and the circuit tests. It passes on `main`. It does not rebuild the WASM (that needs `stellar-cli`, see `scripts/build-contracts.sh`); it only checks that the committed WASM exists and is under 64 KB.

## Built during the hackathon

- Repo created 2026-12-18. The git history is the record. Deadline 2026-12-29.
- **Third-party code, declared.** The verifier crate `ultrahonk_soroban_verifier` (Nethermind, MIT or Apache-2.0) is a dependency, not a copy. The Noir libraries `poseidon` (v0.4.0) and `sha256` (v0.3.0) from `noir-lang` are pulled by `nargo`. The sha256 pins of the `nargo` and `bb` archives in `scripts/install-toolchain.sh` come from that verifier repository's `toolchain` file. I also ran its reference ZK verification once on testnet as a feasibility spike (contract `CDWSVKPFML2B5WJOVSFXGS2Z7JXCB4IENKYDIHVGB3YBSFPGFLLCFMZB`, tx `1e3de3ba…18cb`). It is not part of this project.
- Everything else (circuit, five contracts, tests, scripts, demo) was written for this hackathon.
- **Brand.** Logo redrawn as vector from a supplied raster, palette and tokens in [`brand/`](brand/BRAND.md). Fonts are free (Schibsted Grotesk, Hanken Grotesk, IBM Plex Mono, SIL OFL), shipped with their licences.

## License

MIT, see [LICENSE](LICENSE). Fonts in `brand/fonts` are under the SIL Open Font License 1.1.
