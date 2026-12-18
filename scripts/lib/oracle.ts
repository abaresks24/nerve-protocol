// MOCK revenue oracle. In production this would be a data provider (Stripe,
// a bank aggregator...) signing attested revenue. Here a local secp256k1 key
// signs sha256(startup_id || period || revenue), each a u64 big-endian.
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, randomBytes } from "@noble/hashes/utils.js";

export interface OracleKey {
  secret: string; // hex
  x: string; // hex, 32 bytes
  y: string; // hex, 32 bytes
}

export function newOracleKey(): OracleKey {
  const sk = secp256k1.utils.randomSecretKey();
  const pub = secp256k1.getPublicKey(sk, false); // 0x04 || x || y
  return { secret: bytesToHex(sk), x: bytesToHex(pub.slice(1, 33)), y: bytesToHex(pub.slice(33, 65)) };
}

export function u64be(n: bigint): Uint8Array {
  if (n < 0n || n >= 1n << 64n) throw new Error("u64 out of range");
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, n);
  return b;
}

export function attestationDigest(startupId: bigint, period: bigint, revenue: bigint): Uint8Array {
  const m = new Uint8Array(24);
  m.set(u64be(startupId), 0);
  m.set(u64be(period), 8);
  m.set(u64be(revenue), 16);
  return sha256(m);
}

/** Returns the 64-byte compact (r||s) signature as hex. */
export function attest(key: OracleKey, startupId: bigint, period: bigint, revenue: bigint): string {
  const sig = secp256k1.sign(attestationDigest(startupId, period, revenue), hexToBytes(key.secret), {
    prehash: false,
    lowS: true,
  });
  return bytesToHex(sig);
}

export function randomSalt(): bigint {
  // 31 bytes so it is always < the BN254 scalar field modulus
  return BigInt("0x" + bytesToHex(randomBytes(31)));
}
