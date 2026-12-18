import { secp256k1 } from "@noble/curves/secp256k1.js";
import { hexToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { attest, attestationDigest, newOracleKey, randomSalt, u64be } from "./oracle.js";

describe("mock revenue oracle", () => {
  const key = newOracleKey();
  const pub = hexToBytes("04" + key.x + key.y);

  it("signs sha256(startup_id || period || revenue) verifiably", () => {
    const sig = hexToBytes(attest(key, 1n, 202601n, 123n));
    expect(sig.length).toBe(64);
    expect(secp256k1.verify(sig, attestationDigest(1n, 202601n, 123n), pub, { prehash: false })).toBe(true);
  });

  it("a signature does not verify for another revenue, period or startup", () => {
    const sig = hexToBytes(attest(key, 1n, 202601n, 123n));
    for (const d of [attestationDigest(1n, 202601n, 124n), attestationDigest(1n, 202602n, 123n), attestationDigest(2n, 202601n, 123n)]) {
      expect(secp256k1.verify(sig, d, pub, { prehash: false })).toBe(false);
    }
  });

  it("encodes u64 big-endian and rejects out-of-range values", () => {
    expect([...u64be(258n)]).toEqual([0, 0, 0, 0, 0, 0, 1, 2]);
    expect(() => u64be(-1n)).toThrow();
    expect(() => u64be(1n << 64n)).toThrow();
  });

  it("salts fit in the BN254 scalar field", () => {
    const r = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
    for (let i = 0; i < 20; i++) expect(randomSalt() < r).toBe(true);
  });
});
