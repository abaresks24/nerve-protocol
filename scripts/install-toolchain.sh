#!/usr/bin/env bash
# Installs the exact nargo + bb versions Flowline's UltraHonk ZK verifier needs
# (nargo 1.0.0, bb 6.1.0), checked against pinned SHA-256 hashes, into
# ~/.cache/flowline-toolchain. Nothing on PATH is used or modified.
#   eval "$(bash scripts/install-toolchain.sh env)"   # exports NARGO and BB
set -euo pipefail
NOIR_VERSION=1.0.0
BB_VERSION=6.1.0
case "$(uname -s)_$(uname -m)" in
  Linux_x86_64)  NOIR=x86_64-unknown-linux-gnu; BBOS=amd64-linux
    NOIR_SHA=a62f5b44a6db8ca8f0c20f841aa788ea56776e5aaf2ebd672c02dcf397901264
    BB_SHA=6146d8a9fbe15f6b200397bddd29dde4dc154ae9736be7a4040fb0783ada5ceb ;;
  Darwin_arm64)  NOIR=aarch64-apple-darwin; BBOS=arm64-darwin
    NOIR_SHA=ac2166fc06fe289fd2524f9eb9da228550159c976e88c1013bfc6d0e0b4a2309
    BB_SHA=ae98e57a3a8ad0623276325808a72771ad23afbf119c1725efbdeba9b1fa9a3d ;;
  Darwin_x86_64) NOIR=x86_64-apple-darwin; BBOS=amd64-darwin
    NOIR_SHA=a68f08c656d7b2e0160feee4194feea790d49e582b40b873a72dc8473d73d64f
    BB_SHA=6c2eff9dc7b3e6bdbda3879aa821269fbb6cb1ba3356b0667fccb2f1a9af2b5b ;;
  *) echo "unsupported platform $(uname -s) $(uname -m)" >&2; exit 1 ;;
esac
CACHE="${HOME}/.cache/flowline-toolchain"
sha256() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
ensure() { # tool version url sha
  local tool=$1 v=$2 url=$3 sha=$4 dir="${CACHE}/$1-$2"
  if [[ ! -x "${dir}/bin/${tool}" ]]; then
    echo "• installing ${tool} ${v}" >&2
    local tmp; tmp=$(mktemp -d); curl -fsSL "$url" -o "${tmp}/a.tgz"
    [[ "$(sha256 "${tmp}/a.tgz")" == "$sha" ]] || { echo "sha256 mismatch for ${tool}" >&2; exit 1; }
    mkdir -p "${dir}/bin"; tar -xzf "${tmp}/a.tgz" -C "${tmp}"
    mv "$(find "${tmp}" -type f -name "${tool}" | head -1)" "${dir}/bin/${tool}"
    # bb ships helper files next to the binary on some platforms
    for f in $(find "${tmp}" -type f ! -name a.tgz ! -name "${tool}"); do mv "$f" "${dir}/bin/" 2>/dev/null || true; done
    chmod +x "${dir}/bin/${tool}"; rm -rf "${tmp}"
  fi
  echo "${dir}/bin/${tool}"
}
N=$(ensure nargo "$NOIR_VERSION" "https://github.com/noir-lang/noir/releases/download/v${NOIR_VERSION}/noir-${NOIR}.tar.gz" "$NOIR_SHA")
B=$(ensure bb "$BB_VERSION" "https://github.com/AztecProtocol/aztec-packages/releases/download/v${BB_VERSION}/barretenberg-${BBOS}.tar.gz" "$BB_SHA")
if [[ "${1:-}" == "env" ]]; then echo "export NARGO=$N"; echo "export BB=$B"; else echo "nargo: $($N --version | head -1)"; echo "bb: $($B --version)"; fi
