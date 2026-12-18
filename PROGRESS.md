# PROGRESS

Last update: 2026-12-18.

## Done
- ZK spike on Stellar testnet (reference circuit, Nethermind verifier `develop`, ZK flavour): verified on-chain.
- Noir circuit `circuits/revenue` (oracle ECDSA secp256k1 attestation, private rate bound to a Poseidon2 commitment, `floor(revenue*rate/10000)`, covenant `revenue >= min_revenue`) with 14 accept/reject cases (`npm run circuit:test`).
- Contracts: `pool` (two tranches, shares/NAV, sequential waterfall, write-down), `facility` (open → active → repaid | defaulted), `revenue_verifier` (UltraHonk ZK verification + `(startup_id, period)` nullifier).
- 26 Rust tests (8 facility, 11 pool, 7 verifier incl. real ZK proofs, forged/replayed/truncated cases) + 4 TS tests.
- `npm run demo` end to end on testnet (≈2.5 min): deposits, two facilities, 3 months, default, attacks refused, redemptions. Reference run recorded in `deployments/testnet.json`.
- `cargo fmt`/`clippy -D warnings` clean, TypeScript strict typecheck, GitHub Actions workflow, MIT licence.

## In progress
- Nothing.

## Blocked
- Nothing. The signed-attestation fallback was NOT needed (ZK path works), so it was not built.

## Cut / out of scope
- Web dashboard (cut first, per plan).
- Real revenue provider, KYC, legal wrapper, audit (see README "What's real vs mocked").
- CI has not been executed on GitHub yet (repo not pushed); the same commands pass locally.
