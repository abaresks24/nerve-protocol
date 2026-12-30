#!/usr/bin/env bash
# Rebuild the contracts and refresh the committed WASM in deployments/wasm.
# Needs: rust (wasm32v1-none target) and stellar-cli >= 30.
set -euo pipefail
cd "$(dirname "$0")/.."
stellar contract build
mkdir -p deployments/wasm
for c in pool facility revenue_verifier registry mailbox; do cp "target/wasm32v1-none/release/${c}.wasm" "deployments/wasm/${c}.wasm"; done
shasum -a 256 deployments/wasm/*.wasm
