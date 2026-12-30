# AGENTS.md: running Nerve Protocol

Nerve Protocol (formerly Flowline) is revenue-based financing on Stellar testnet with Noir/UltraHonk zero-knowledge revenue proofs.

## Prerequisites
- Node.js >= 20 and npm
- `git`, `curl` (the Noir circuit pulls two small libraries from GitHub on first compile; nargo 1.0.0 and bb 6.1.0 are downloaded and sha256-checked automatically)
- Outbound internet access to `soroban-testnet.stellar.org`, `friendbot.stellar.org`, `github.com`
- Supported: macOS (arm64/x64), Linux x64. Rust is NOT needed to run the demo (compiled WASM is committed in `deployments/wasm/`); it is needed only to run `cargo test` or rebuild the contracts.

## Environment variables
All optional; defaults target the public testnet. No secrets are needed. See `.env.example`.
- `STELLAR_RPC_URL` (default `https://soroban-testnet.stellar.org`)
- `STELLAR_NETWORK_PASSPHRASE` (default testnet)
- `FRIENDBOT_URL` (default `https://friendbot.stellar.org`)

Test keys are generated on first run into `./keys/` (git-ignored). Never commit them.

## One command
```bash
npm ci && npm run demo
```
Takes about 2.5 to 4 minutes. It funds accounts via friendbot, deploys fresh contracts, runs the full scenario and prints stellar.expert links; it rewrites `deployments/testnet.json`.

## Other commands
- `npm run test:all`: TypeScript typecheck, TS tests, Noir circuit tests, Rust tests
- `npm run circuit:test`: 14 circuit accept/reject cases (needs the toolchain; downloaded automatically)
- `cargo test --workspace`: contract tests (Rust >= 1.92)
- `npm run build:contracts`: rebuild WASM (needs `stellar-cli` 30 and the `wasm32v1-none` target)
- `npm run gen:fixtures`: regenerate the proof fixtures used by the verifier tests

## Layout
`contracts/{pool,facility,revenue_verifier,registry,mailbox}` Soroban contracts · `circuits/revenue` Noir circuit · `scripts/` toolchain, oracle mock, proving · `demo/run.ts` the end-to-end scenario.

## Brand
`brand/BRAND.md` holds the identity (logo, palette, type, tone). The terminal output in `demo/run.ts` uses `scripts/lib/term.ts`, which reads `brand/tokens.json`. Generated brand files are committed; rebuild with `python3 brand/build/build_all.py` (needs fonttools, brotli, uharfbuzz, Chrome). Not needed to run the protocol.
