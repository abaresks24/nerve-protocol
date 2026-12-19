// Circuit tests: every statement the circuit enforces gets a passing case and a
// failing case. A "fail" case must be rejected by `nargo execute` (unsatisfiable witness).
import { newOracleKey, randomSalt, attest } from "./lib/oracle.js";
import { computeCommitments, prove, type ProofInput } from "./lib/noir.js";

const U = 10_000_000n; // 1 USD in token base units (7 decimals)
const oracle = newOracleKey();
const other = newOracleKey();
const rateBps = 800n;
const salt = randomSalt();
const c = computeCommitments(rateBps, salt, oracle);

const base: ProofInput = {
  startupId: 1n, period: 202601n, revenue: 120_000n * U, rateBps, rateSalt: salt, minRevenue: 50_000n * U,
  amountDue: (120_000n * U * rateBps) / 10000n, oracle, oracleKeyHash: c.oracleKeyHash, rateCommitment: c.rateCommitment,
};

let n = 0, failed = 0;
function expect(name: string, shouldPass: boolean, input: ProofInput) {
  let passed = true;
  try { prove(input, `ct${n++}`); } catch { passed = false; }
  const ok = passed === shouldPass;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} (${shouldPass ? "accepted" : "rejected"} as expected: ${ok})`);
}

expect("valid attestation, rate and covenant", true, base);
expect("amount rounds down (floor)", true, { ...base, revenue: 100_001n, minRevenue: 1n, amountDue: (100_001n * rateBps) / 10000n });
expect("revenue exactly at covenant threshold", true, { ...base, minRevenue: base.revenue });
expect("amount_due overstated by 1", false, { ...base, amountDue: base.amountDue + 1n });
expect("amount_due understated by 1", false, { ...base, amountDue: base.amountDue - 1n });
expect("revenue below covenant", false, { ...base, minRevenue: base.revenue + 1n });
expect("rate differs from commitment", false, { ...base, rateBps: 900n, amountDue: (base.revenue * 900n) / 10000n });
expect("wrong salt for the commitment", false, { ...base, rateSalt: salt + 1n });
expect("signature from a different oracle key", false, {
  ...base, signatureHex: attest(other, base.startupId, base.period, base.revenue),
});
expect("signature over different revenue", false, {
  ...base, signatureHex: attest(oracle, base.startupId, base.period, base.revenue - 1n),
});
expect("signature for another period (replayed attestation)", false, {
  ...base, signatureHex: attest(oracle, base.startupId, base.period + 1n, base.revenue),
});
expect("signature for another startup", false, { ...base, signatureHex: attest(oracle, 2n, base.period, base.revenue) });
expect("public oracle key hash does not match key", false, { ...base, oracleKeyHash: base.oracleKeyHash + 1n });
expect("rate above 100%", false, {
  ...base, rateBps: 10_001n, rateSalt: salt,
  rateCommitment: computeCommitments(10_001n, salt, oracle).rateCommitment,
  amountDue: (base.revenue * 10_001n) / 10000n,
});

console.log(failed === 0 ? "\nall circuit tests behaved as expected" : `\n${failed} circuit test(s) FAILED`);
process.exit(failed === 0 ? 0 : 1);
