# PROGRESS

Project name: Nerve Protocol (called Flowline until 2026-12-19; package and crate names keep the old prefix).

Last update: 2026-12-29 (submission day).

## Done
- Noir circuit `circuits/revenue`: oracle ECDSA secp256k1 attestation, private rate bound to a Poseidon2 commitment, `floor(revenue*rate/10000)`, covenant `revenue >= min_revenue`. 14 accept and reject cases.
- Contracts: `pool` (two tranches, shares and NAV, sequential waterfall, write-down), `facility` (open, then repaid or defaulted), `revenue_verifier` (UltraHonk ZK verification and `(startup_id, period)` nullifier), `registry` (document hashes, auditor verdicts, figures published with the borrower's signature).
- 34 Rust tests, 14 circuit tests, 4 TypeScript tests. `cargo fmt` and `clippy -D warnings` clean. CI green on `main`.
- `npm run demo` end to end on Stellar testnet (about 3 minutes). Everything is in USD (`tUSDC` test asset).
- Brand identity and a static Next.js site in `web/`, live at https://nerve-protocol.vercel.app.

## Not built
- Revenue splitter ("mailbox") that repays first and pays the rest out through a Stellar anchor. Designed, not started. A facility does not yet require a validated agreement document to open.
- Real revenue oracle, KYC, legal wrapper, audit, mainnet. See README "Real, mocked, out of scope".
