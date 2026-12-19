<img src="brand/og/readme-banner.png" alt="Nerve Protocol" width="100%">

# Capital is the nerve of war.

Revenue-based financing for fintechs worldwide. Repaid pro rata. Proven in zero-knowledge.

[\[How to run\]](#how-to-run) &nbsp; [\[Contracts on testnet\]](#contracts-on-testnet) &nbsp; [\[Real, mocked, out of scope\]](#real-mocked-out-of-scope) &nbsp; [\[Security notes\]](#security-notes)

The line plays on a French saying, « l'argent est le nerf de la guerre »: wars go to whoever holds the money. Fintechs are the same, and so is the name. Nerve Protocol was called Flowline while it was built; package and crate names still carry that prefix.

This is a hackathon project for Stellar Hacks: Full Orbit. It runs on **Stellar testnet**. The revenue oracle is **mocked**. Loans are made, repaid and accounted in USD only; the market is fintechs anywhere in the world. The stablecoin is a test token, **`tUSDC`, not Circle's USDC**. There are no partners, no investors and no users.

| SENIOR RETURN | JUNIOR RETURN | PROOF SIZE | ONE REPAYMENT |
|---:|---:|---:|---:|
| **+1.00%** | **−39.00%** | **8,768 B** | **119 M CPU** |

Figures come from the reference run below. CPU is the simulated cost of one repayment transaction: proof verification, waterfall and token transfers.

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
| circuit | `circuits/revenue` | the three statements above, in Noir |
| tooling | `scripts/`, `demo/` | pinned toolchain, mock oracle, proving, deployment, demo |

## How to run

Prerequisites: Node.js 20 or later, `git`, `curl`, internet access. Rust is not needed: compiled WASM is committed.

```bash
npm ci && npm run demo
```

It takes 2.5 to 4 minutes. It funds test accounts through friendbot, wraps `tUSDC`, deploys the three contracts, plays the scenario and prints one stellar.expert link per transaction. Proofs are generated live, about 0.3 s each. `nargo` and `bb` are downloaded and sha256-checked on first use. Test keys are generated into `./keys` and git-ignored. Environment variables: [AGENTS.md](AGENTS.md).

<img src="brand/screenshots/cli-demo.png" alt="Terminal output of the demo: month 1 repayments, attacks refused, default declared." width="100%">

The scenario:

1. Fund accounts, wrap the `tUSDC` test asset.
2. Deploy verifier (with the circuit's verification key), pool, facility.
3. Senior lender deposits 70,000. Junior lender deposits 30,000.
4. Open facility A (healthy SaaS) and B (will default). Each: 20,000 advance, 23,000 cap.
5. Three months: oracle (mock), ZK proof, repayment verified on-chain, waterfall.
6. B goes silent. Grace expires. Default declared. Junior absorbs the loss.
7. Seven attacks, all refused: replayed proof, proof reused for another period, one flipped bit, under-declared amount, covenant breach (the circuit cannot produce a proof), early default declaration, repayment on a closed facility.
8. Lenders redeem.

Reference run, from `deployments/testnet.json`: Senior 70,000 in, 70,700 out. Junior 30,000 in, 18,300 out. A repaid its full 23,000. B repaid 6,000 and defaulted, a 14,000 loss taken entirely by Junior.

Other commands: `npm run test:all` (typecheck, TS tests, circuit tests, Rust tests), `cargo test --workspace`, `npm run build:contracts`.

## Website

`web/` is a Next.js site in the same brand: home, lenders, startups, proof, status, contracts. It is static and reads the reference run from `web/data/reference-run.json` (refresh with `npm run sync-data` inside `web/`). There is no wallet and no live app. It shows what the demo did.

```bash
cd web && npm ci && npm run dev
```

## Contracts on testnet

Reference run, 2026-12-19. Each `npm run demo` deploys a fresh set and overwrites `deployments/testnet.json`. The IDs below are the committed reference run.

| Contract | ID | |
|---|---|---|
| revenue_verifier | `CBCGIHVMMF5KMEG3CHXXYGBA5XFGCRPRIVYPEYLCXPAWCO5IS4QZYH3D` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/contract/CBCGIHVMMF5KMEG3CHXXYGBA5XFGCRPRIVYPEYLCXPAWCO5IS4QZYH3D) |
| pool | `CCAYXLP5U35IZKLOSBFCDKSCHHTYKCZKJA2ZM6RXCIICXFYESM6PFFF3` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/contract/CCAYXLP5U35IZKLOSBFCDKSCHHTYKCZKJA2ZM6RXCIICXFYESM6PFFF3) |
| facility | `CB4AIP66GUJDVOD5FUDE4PT4PH5AVOFOTZK2BEX55SJFFHCR32L7VL65` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/contract/CB4AIP66GUJDVOD5FUDE4PT4PH5AVOFOTZK2BEX55SJFFHCR32L7VL65) |
| tUSDC (SAC, issuer `GAKCB6X6…VSXJ`) | `CDGVPDVLCNCSAJR5374JMIRJ4H6AQNB6LRHZHV2JO7XZTJADLIMB3NXT` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/contract/CDGVPDVLCNCSAJR5374JMIRJ4H6AQNB6LRHZHV2JO7XZTJADLIMB3NXT) |

Key transactions. All 21 are in `deployments/testnet.json`.

| Step | Hash | |
|---|---|---|
| Senior deposit 70,000 | `2f324096…ee98` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/tx/2f324096713581d81443e265dfba6a8330de222f265bf66e76b1f7acd9a0ee98) |
| Open facility A | `cc5a3aaf…9023` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/tx/cc5a3aafd3fa7e1b883ee1b7334c8e0ba688a5be398b55f3cb09568b24309023) |
| Repay A, 202601 (proof verified on-chain) | `6da13f3b…54c7` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/tx/6da13f3bdf0a0b7b12d8d16c544862c1c97a3f72305b5d86e441cbeac9a154c7) |
| Repay A, 202602 | `5eed0361…1eee` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/tx/5eed0361575e509d019a963fbae1c151e8c79af417b1a4cf7f51f970ef811eee) |
| Repay A, 202603 (closes facility) | `9084498b…a00b` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/tx/9084498b558ca85ac8cd2661f2285d2d9e6388c413775baeec5de76af8eca00b) |
| Repay B, 202601 | `c032d379…32b4` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/tx/c032d3798284e0cb81a0848a023716531d803c9764c0ef83ee5e5162b5ae32b4) |
| Declare default B (write-down) | `9088d7c5…09e1` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/tx/9088d7c59ab14d7763045639fb8e8a2b0205093fe46f7fe9b6aafd39a96a09e1) |
| Junior redeems | `9e6870a5…9a5b` | [\[View on explorer\]](https://stellar.expert/explorer/testnet/tx/9e6870a552ee33c48d23e117901b6a5acd842c649a6768c6ae11e5e943b09a5b) |

Measured: one repayment (UltraHonk ZK verification, waterfall, token transfers) simulates at about 119 M CPU instructions on Protocol 30. The 8,768-byte proof fits in one transaction. In the Rust test environment, verification alone costs about 78 M.

## Real, mocked, out of scope

**Real, verified on testnet.** The three contracts. On-chain UltraHonk ZK verification of the monthly proof. Nullifier anti-replay. The two-tranche waterfall and write-down. Share and NAV accounting. Grace-period default. The attacks above being refused.

**Mocked.**
- **Revenue oracle.** A local script holds a secp256k1 key and signs whatever revenue the demo gives it. No Stripe, bank or accounting integration. The oracle key hash is fixed at verifier deployment.
- **`tUSDC`.** A classic Stellar asset wrapped as a Stellar Asset Contract, issued by a throwaway test account. It is not Circle's USDC: the demo issues its own test asset so it can mint balances without a faucet.
- **Underwriter** is an admin account. **Startups and lenders** are friendbot accounts. No identity.
- **Time.** Facility B uses a 20 s period and 10 s grace so the default happens during the demo. A real period would be about a month.

**Out of scope.** Legal framework (SPV, assignment of receivables, enforcement). KYC and AML. Credit scoring. An audit of any of this code. Mainnet. A web dashboard (cut, per plan). Multiple oracles and key rotation. Upgradeability. Pro-rata or queued withdrawals when cash is lent out.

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
| Contracts, Rust: pool 11, facility 8, verifier 7 (real ZK proofs: valid, forged, replayed, truncated, wrong statement) | 26 | `cargo test --workspace` |
| Noir circuit accept and reject cases | 14 | `npm run circuit:test` |
| TypeScript, oracle | 4 | `npm test` |

`cargo fmt --check` and `cargo clippy --workspace --all-targets -- -D warnings` are clean. `npm run lint` is a strict TypeScript typecheck. A GitHub Actions workflow runs fmt, clippy, the Rust tests, the typecheck, the TS tests and the circuit tests. It passes on `main`. It does not rebuild the WASM (that needs `stellar-cli`, see `scripts/build-contracts.sh`); it only checks that the committed WASM exists and is under 64 KB.

## Built during the hackathon

- Repo created 2026-12-18. The git history is the record. Deadline 2026-12-29.
- **Third-party code, declared.** The verifier crate `ultrahonk_soroban_verifier` (Nethermind, MIT or Apache-2.0) is a dependency, not a copy. The Noir libraries `poseidon` (v0.4.0) and `sha256` (v0.3.0) from `noir-lang` are pulled by `nargo`. The sha256 pins of the `nargo` and `bb` archives in `scripts/install-toolchain.sh` come from that verifier repository's `toolchain` file. I also ran its reference ZK verification once on testnet as a feasibility spike (contract `CDWSVKPFML2B5WJOVSFXGS2Z7JXCB4IENKYDIHVGB3YBSFPGFLLCFMZB`, tx `1e3de3ba…18cb`). It is not part of this project.
- Everything else (circuit, three contracts, tests, scripts, demo) was written for this hackathon.
- **Brand.** Logo redrawn as vector from a supplied raster, palette and tokens in [`brand/`](brand/BRAND.md). Fonts are free (Schibsted Grotesk, Hanken Grotesk, IBM Plex Mono, SIL OFL), shipped with their licences.

## License

MIT, see [LICENSE](LICENSE). Fonts in `brand/fonts` are under the SIL Open Font License 1.1.
