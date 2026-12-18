# Flowline

**Revenue-based financing for European startups, funded by a two-tranche on-chain pool, with monthly revenue proven in zero knowledge. Built on Stellar (Soroban).**

> Hackathon: Stellar Hacks: Full Orbit. Everything below that says "verified" was run on Stellar **testnet**. The stablecoin is a **test token (`tEURC`), not Circle's EURC**.

## What it is

- Lenders deposit into a pool with two tranches. **Junior** absorbs losses first and earns the residual. **Senior** is paid first (capital + a fixed coupon) and earns less.
- An **underwriter** (an admin account in this demo) opens a **facility** for an approved startup: an advance, a repayment cap (here 1.15x the advance), a public revenue covenant, and a revenue-share rate that stays **private**.
- Each month the startup **proves its revenue in zero knowledge** and repays its share. The pool distributes it through a **waterfall**: Senior first (principal + coupon), then Junior.
- If the startup stops paying past a grace period, the underwriter declares a **default**. The loss is absorbed by the Junior tranche first, then the Senior.

## Who it's for

- **Startups (SaaS, recurring revenue, Europe):** non-dilutive financing repaid as a percentage of revenue, the model offered off-chain by Silvr and Karmen (comparables only; no affiliation, no data from them is used).
- **Lenders:** a choice between a protected, lower-yield Senior and a first-loss, higher-yield Junior.
- **Underwriters:** a transparent ledger of advances, repayments and losses, with a covenant enforced by the proof system instead of by trust.

## Why on-chain + ZK

- **On-chain:** the waterfall, the loss ordering and the share accounting are public and deterministic. Lenders can check the rules the money follows.
- **ZK:** a startup's monthly revenue and its negotiated rate are commercially sensitive. The proof convinces the contract that *the oracle attested this revenue*, that *the repaid amount equals the agreed share of it*, and that *the covenant holds*, without publishing revenue or rate.

## Architecture

```
 mock revenue oracle ──signs (startup_id, period, revenue)──┐
 (secp256k1, local script)                                  ▼
                                   Noir circuit  circuits/revenue
                                   (private: revenue, rate, salt, signature)
                                   (public : startup_id, period, oracle_key_hash,
                                             rate_commitment, min_revenue, amount_due)
                                                │  UltraHonk ZK proof (bb 6.1.0, Keccak transcript)
                                                ▼
 startup ──repay(id, period, amount_due, proof)──▶ facility ──verify_repayment──▶ revenue_verifier
                                                      │                             (UltraHonk ZK verifier,
                                                      │ repay / fund / write_off     nullifier (startup_id, period))
                                                      ▼
 lenders ◀──deposit / withdraw──▶ pool  (Senior tranche | Junior tranche, NAV + shares, tEURC SAC)
```

| Component | Path | Role |
|---|---|---|
| `pool` | `contracts/pool` | tranches, shares, NAV, waterfall, write-down |
| `facility` | `contracts/facility` | advance lifecycle: Active → Repaid \| Defaulted, grace period, default declaration |
| `revenue_verifier` | `contracts/revenue_verifier` | verifies the ZK proof against the public statement, burns the `(startup_id, period)` nullifier |
| circuit | `circuits/revenue` | Noir circuit (3 statements below) |
| tooling | `scripts/`, `demo/` | pinned toolchain, mock oracle, proving, deployment, end-to-end demo |

### What the circuit proves
1. `revenue` carries a valid **ECDSA secp256k1** signature from the oracle over `sha256(startup_id ‖ period ‖ revenue)`; the oracle key is bound to the public `oracle_key_hash` (Poseidon2).
2. `amount_due == floor(revenue * rate_bps / 10000)` where `rate_bps` is private and opens the public `rate_commitment = Poseidon2(rate_bps, salt)`; `rate_bps <= 10000`; `revenue < 2^48`.
3. Covenant: `revenue >= min_revenue`.

### Waterfall (documented rounding: floor, in the pool's favour)
- A facility advance `A` is funded 70% by Senior (`senior_funding_bps`), the rest by Junior. Senior is owed `its funded part + 5%` of that part (`senior_coupon_bps`); Junior is owed the rest of the cap.
- Each repayment fills Senior's remaining entitlement first, then Junior. Within a tranche, money returns principal first and the excess is income to that tranche's NAV.
- On default, the unrecovered principal is a loss applied to Junior NAV first, then Senior. Invariant tested after every operation: `NAV_senior + NAV_junior = cash + outstanding principal`.

## How to run (one command)

Prerequisites: Node.js ≥ 20, `git`, `curl`, internet access. Rust is **not** needed (compiled WASM is committed).

```bash
npm ci && npm run demo
```

About 2.5 to 4 minutes. It creates and funds test accounts (friendbot), wraps `tEURC`, deploys the three contracts, then plays the scenario (see below) and prints a stellar.expert link per transaction. Proofs are generated live (≈0.3 s each, `nargo` + `bb` are downloaded and sha256-checked on first use). Test keys are generated into `./keys` (git-ignored). Details and env vars: [AGENTS.md](AGENTS.md).

### What the demo does
1. Funds accounts, wraps the `tEURC` test asset. 2. Deploys the verifier (with the circuit's verification key), pool and facility. 3. A Senior lender deposits 70,000 and a Junior lender 30,000. 4. Opens facility A (healthy SaaS) and B (will default), each 20,000 advance, 23,000 cap. 5. Three months: oracle (mock) → ZK proof → repayment verified on-chain → waterfall. 6. B goes silent, grace expires, default declared, Junior absorbs the loss. 7. Attacks, all refused: replayed proof, proof reused for another period, one flipped bit, under-declared amount, covenant breach (the circuit cannot even produce a proof), early default declaration, repayment on a closed facility. 8. Lenders redeem; summary printed.

Result of the reference run (from `deployments/testnet.json`): Senior deposited 70,000 → redeemed 70,700 (+1.00%); Junior 30,000 → 18,300 (−39.00%): A repaid its full 23,000, B repaid 6,000 and defaulted for a 14,000 loss, entirely absorbed by Junior.

Other commands: `npm run test:all` (typecheck + TS tests + circuit tests + Rust tests), `cargo test --workspace`, `npm run build:contracts`.

## Testnet deployment (reference run, 2026-12-18)

`npm run demo` deploys a **fresh** set of contracts each run and overwrites `deployments/testnet.json`. The IDs below are from the reference run committed in this repo.

| | ID |
|---|---|
| revenue_verifier | [`CBROVUPSCZZE4JEOKWXC6DQVSEUBVYBCMDWMC2WLYSCAJXJJ7SCQADQP`](https://stellar.expert/explorer/testnet/contract/CBROVUPSCZZE4JEOKWXC6DQVSEUBVYBCMDWMC2WLYSCAJXJJ7SCQADQP) |
| pool | [`CABQ4OE3TL7WXVY3GKSVRS4AI6K3IZUWBJTPDJWZFNV7TQVXTIIVJT6Y`](https://stellar.expert/explorer/testnet/contract/CABQ4OE3TL7WXVY3GKSVRS4AI6K3IZUWBJTPDJWZFNV7TQVXTIIVJT6Y) |
| facility | [`CAIYYVLTUJXZJA3GJJHJHTLMU4IHS3U3IAMOMWNZSR2ALAUY2SYG5AI3`](https://stellar.expert/explorer/testnet/contract/CAIYYVLTUJXZJA3GJJHJHTLMU4IHS3U3IAMOMWNZSR2ALAUY2SYG5AI3) |
| tEURC (SAC, issuer `GAKCB6X6…VSXJ`) | [`CBLM6TBQJCKHGZF2Q6G4A6AXIVTBYHHDUU6FDUYUY5WOJLFFPINQNA3N`](https://stellar.expert/explorer/testnet/contract/CBLM6TBQJCKHGZF2Q6G4A6AXIVTBYHHDUU6FDUYUY5WOJLFFPINQNA3N) |

Key transactions (all 21 are in `deployments/testnet.json`):

| Step | Transaction |
|---|---|
| Senior deposit 70,000 | [`e08b09ca…6c68`](https://stellar.expert/explorer/testnet/tx/e08b09ca91ce61810aecd9837a360e9098201eff713500ab0e1b86da1a1b6c68) |
| Open facility A | [`78c8ab08…efc7`](https://stellar.expert/explorer/testnet/tx/78c8ab089c47cede9e25af0ae8707b8eb6c39074bbb41e8a95cca72d01fcefc7) |
| Repay A, 202601 (ZK proof verified on-chain) | [`7bcfc876…5123`](https://stellar.expert/explorer/testnet/tx/7bcfc8768b97ba0a81185d708c34b5610a8621466e4d6d51df61cef26c635123) |
| Repay A, 202602 | [`d671d133…cb0d`](https://stellar.expert/explorer/testnet/tx/d671d133d89d9bd3eedf2dc3651c295d480897e015adae015ae63530f822cb0d) |
| Repay A, 202603 (closes facility) | [`a23e50a4…f1bc`](https://stellar.expert/explorer/testnet/tx/a23e50a4b5e3666003809dcfcb918f3609d9334977b531752121d9f47e9cf1bc) |
| Repay B, 202601 | [`40651c9d…e968`](https://stellar.expert/explorer/testnet/tx/40651c9da9987937a5275376f2e4040f9c5275e94e0ce037c27318e0a683e968) |
| Declare default B (write-down) | [`d8baae67…0a5b`](https://stellar.expert/explorer/testnet/tx/d8baae679fc8dd07025bdb05e66e04ac0a36ff24f737d9a33875f4351e370a5b) |
| Junior redeems | [`f8634dbe…b993`](https://stellar.expert/explorer/testnet/tx/f8634dbe3b19c7bad6bb2004fc15d229d6612fef5b7cba80b6dfa854c633b993) |

Measured: one repayment transaction (UltraHonk ZK verification + waterfall + token transfers) simulates at about **119 M CPU instructions** on Protocol 30; the 8,768-byte proof fits in a single transaction. In the Rust test environment the verification alone costs about 78 M instructions.

## What's real vs mocked vs out of scope

**Real (verified on testnet):** the three contracts; on-chain UltraHonk ZK verification of the monthly proof; nullifier anti-replay; the two-tranche waterfall and write-down; share/NAV accounting; grace-period default; the attacks listed above being refused.

**Mocked (be aware):**
- **Revenue oracle.** A local script holds a secp256k1 key and signs whatever revenue the demo gives it. No Stripe, bank or accounting integration. The oracle key hash is fixed at verifier deployment.
- **`tEURC`.** A classic Stellar asset wrapped as a Stellar Asset Contract, issued by a throwaway test account. I did not find an official Circle EURC on testnet. It is **not** Circle's EURC.
- **Underwriter** = an admin account. **Startups and lenders** = accounts created through friendbot. No identity.
- **Time.** Facility B uses a 20 s period and 10 s grace so the default happens during the demo; production periods would be about a month.

**Out of scope:** legal framework (SPV, assignment of receivables, enforcement), KYC/AML, credit scoring, an audit of any of this code, mainnet, a web dashboard (cut, per plan), multiple oracles/key rotation, upgradeability, and pro-rata/queued withdrawals when cash is lent out.

## Security notes and limits

- **Privacy scope.** The repaid `amount_due` is **public**; only the revenue and the rate are hidden. Because `amount_due = revenue × rate`, an observer who knows (or guesses) the rate can recover revenue, and the underwriter knows both. Month-to-month changes in `amount_due` also reveal revenue trends. This is selective hiding, not full confidentiality.
- **The ZK verifier is third-party and young.** The ZK flavour of Nethermind's `rs-soroban-ultrahonk` was merged to its `develop` branch on 2026-12-18. The published crate (0.1.1) is non-ZK only, so this repo pins a git commit (`9b10d9f9`). Stellar's developer docs state that an earlier revision of the non-ZK verifier was audited by OpenZeppelin (I did not independently review that report); I found no audit of the ZK path this project depends on, so treat it as **not audited**. Do not treat the privacy guarantee as audited.
- **Toolchain pinning matters.** Verification keys only validate with the exact `nargo 1.0.0` + `bb 6.1.0` pair (installed by `scripts/install-toolchain.sh` with sha256 checks).
- **Proof ≠ authorization.** The verifier does not bind a proof to a caller. Only the registered facility contract can call it, the facility requires the startup's auth, and replays are blocked by the `(startup_id, period)` nullifier and the strictly-increasing period check (never by proof bytes, which are not unique).
- **Oracle trust.** A compromised oracle key can attest any revenue. The proof only shows the data is signed, not that it is true.
- **Liquidity.** Withdrawals are limited by pool cash; funds lent out cannot be withdrawn until repaid. A fully written-off tranche's shares are worth 0 and refuse new deposits.
- **Numeric limits.** Revenue is capped at 2^48 base units (about 28.1 M tEURC at 7 decimals) per period. All pool arithmetic is checked integer math; rounding is floor and is covered by an invariant test.
- **Admin power.** The underwriter can open any facility and declare default after the grace period. There is no governance or timelock.

## Tests

| Suite | Count | Command |
|---|---|---|
| Contracts (Rust): pool 11, facility 8, verifier 7 (real ZK proofs, forged, replayed, truncated, wrong statement) | 26 | `cargo test --workspace` |
| Noir circuit accept/reject cases | 14 | `npm run circuit:test` |
| TypeScript (oracle) | 4 | `npm test` |

`cargo fmt --check` and `cargo clippy --workspace --all-targets -- -D warnings` are clean; `npm run lint` is a strict TypeScript typecheck. A GitHub Actions workflow runs all of the above, but **it has not yet been executed on GitHub** (the repo was not pushed at the time of writing).

## Built during the hackathon

- Repo created 2026-12-18 (git history is the record). Work until the deadline of 2026-12-29.
- **Third-party code, declared:** the on-chain ZK verifier crate `ultrahonk_soroban_verifier` (Nethermind, MIT/Apache-2.0) is used as a dependency, not copied; the Noir libraries `poseidon` (v0.4.0) and `sha256` (v0.3.0) from `noir-lang` are pulled by `nargo`; the sha256 pins of `nargo`/`bb` release archives in `scripts/install-toolchain.sh` were taken from that verifier repository's `toolchain` file. I also ran that repository's reference ZK verification once on testnet as a feasibility spike (contract `CDWSVKPFML2B5WJOVSFXGS2Z7JXCB4IENKYDIHVGB3YBSFPGFLLCFMZB`, tx `1e3de3ba…18cb`); it is not part of Flowline.
- Everything else (circuit, three contracts, tests, scripts, demo) was written for this hackathon.

## License

MIT, see [LICENSE](LICENSE).
