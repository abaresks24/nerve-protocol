// Local proof smoke test: oracle attests revenue, circuit proves, bb verifies.
import { newOracleKey, randomSalt } from "./lib/oracle.js";
import { computeCommitments, prove } from "./lib/noir.js";

const oracle = newOracleKey();
const rateBps = 800n, salt = randomSalt(), revenue = 120_000n, minRevenue = 50_000n;
const c = computeCommitments(rateBps, salt, oracle);
const t0 = Date.now();
const a = prove(
  { startupId: 1n, period: 202601n, revenue, rateBps, rateSalt: salt, minRevenue,
    amountDue: (revenue * rateBps) / 10000n, oracle, oracleKeyHash: c.oracleKeyHash, rateCommitment: c.rateCommitment },
  "smoke",
);
console.log(`proof ${a.proof.length} B, public inputs ${a.publicInputs.length} B, vk ${a.vk.length} B, ${(Date.now() - t0) / 1000}s`);
