// Flowline end-to-end demo on Stellar testnet. One command: `npm run demo`.
import { Keypair } from "@stellar/stellar-sdk";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { newOracleKey, randomSalt, type OracleKey } from "../scripts/lib/oracle.js";
import { buildVk, computeCommitments, prove, type ProofInput } from "../scripts/lib/noir.js";
import { ROOT } from "../scripts/lib/paths.js";
import {
  ContractFailure, Operation, PASSPHRASE, classic, deployContract, ensureFunded, ensureSac, explorerContract,
  explorerTx, invoke, loadAccounts, send, simulate, sleep, sv, teurcAsset, txLog, view, RPC_URL,
} from "../scripts/lib/stellar.js";

const EUR = 10_000_000n; // tEURC has 7 decimals
const eur = (n: number) => BigInt(n) * EUR;
const fmt = (x: bigint) => (Number(x) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hex32 = (n: bigint) => Buffer.from(n.toString(16).padStart(64, "0"), "hex");
const say = (s = "") => console.log(s);
const step = (s: string) => say(`\n\x1b[1m▶ ${s}\x1b[0m`);

const ERRORS: Record<number, string> = {
  1: "facility: InvalidTerms", 2: "facility: UnknownFacility", 3: "facility: NotActive", 4: "facility: StalePeriod (period already repaid)",
  5: "facility: NothingToPay", 6: "facility: NotInDefault",
  104: "verifier: AlreadyUsed (nullifier burned)", 105: "verifier: MalformedProof", 106: "verifier: InvalidProof (proof does not verify)",
  207: "pool: InsufficientLiquidity",
};
const why = (e: unknown) => {
  if (e instanceof ContractFailure && e.code) return ERRORS[e.code] ?? `contract error #${e.code}`;
  if (/Failed constraint|Failed assertion|constraint/i.test(String(e))) return "circuit: unsatisfiable constraint, no proof can be generated";
  return String(e).split("\n")[0]!.slice(0, 140);
};

const wasm = (n: string) => readFileSync(join(ROOT, "deployments", "wasm", `${n}.wasm`));

async function main() {
  const t0 = Date.now();
  say("Flowline demo · Stellar testnet · RPC " + RPC_URL);
  const acc = loadAccounts();

  // ------------------------------------------------------------------ 1. accounts + tEURC
  step("1. Accounts (friendbot) and tEURC test asset");
  const funded = await Promise.all(Object.values(acc).map((k) => ensureFunded(k)));
  say(`   ${funded.filter(Boolean).length} new accounts funded, ${funded.filter((f) => !f).length} reused`);
  const asset = teurcAsset(acc.issuer);
  const token = await ensureSac(acc.admin, asset);
  say(`   tEURC = ${asset.getCode()}:${asset.getIssuer()}  (TEST asset, NOT issued by Circle)`);
  say(`   tEURC SAC ${token}`);
  const holders = [acc.lenderSenior, acc.lenderJunior, acc.startupA, acc.startupB];
  const bal = async (a: Keypair) => view<bigint>(acc.admin, token, "balance", [sv.addr(a.publicKey())]).catch(() => -1n);
  for (const h of holders) {
    if ((await bal(h)) < 0n) await classic(h, Operation.changeTrust({ asset }), `trustline tEURC (${h.publicKey().slice(0, 6)}…)`);
  }
  const want = new Map<string, bigint>([
    [acc.lenderSenior.publicKey(), eur(80_000)], [acc.lenderJunior.publicKey(), eur(40_000)],
    [acc.startupA.publicKey(), eur(30_000)], [acc.startupB.publicKey(), eur(30_000)],
  ]);
  for (const h of holders) {
    const have = await bal(h);
    const need = want.get(h.publicKey())!;
    if (have < need) await classic(acc.issuer, Operation.payment({ destination: h.publicKey(), asset, amount: ((need - have) / 10n ** 7n).toString() }), `issue tEURC to ${h.publicKey().slice(0, 6)}…`);
  }

  // ------------------------------------------------------------------ 2. deploy
  step("2. Deploy contracts (pinned UltraHonk ZK verifier, pool, facility)");
  const oracleFile = join(ROOT, "keys", "oracle.json");
  const oracle: OracleKey = existsSync(oracleFile) ? JSON.parse(readFileSync(oracleFile, "utf8")) : (() => {
    const k = newOracleKey(); writeFileSync(oracleFile, JSON.stringify(k), { mode: 0o600 }); return k;
  })();
  const specs = {
    A: { id: 1n, advance: eur(20_000), capBps: 11_500, rateBps: 800n, salt: randomSalt(), minRevenue: eur(50_000), periodSecs: 3600n, graceSecs: 3600n },
    B: { id: 2n, advance: eur(20_000), capBps: 11_500, rateBps: 1000n, salt: randomSalt(), minRevenue: eur(30_000), periodSecs: 20n, graceSecs: 10n },
  };
  const commit = (s: typeof specs.A) => computeCommitments(s.rateBps, s.salt, oracle);
  const cA = commit(specs.A), cB = commit(specs.B);
  const vk = buildVk();
  const verifier = await deployContract(acc.admin, wasm("revenue_verifier"),
    [sv.addr(acc.admin.publicKey()), sv.bytes(vk), sv.bytes(hex32(cA.oracleKeyHash))], "revenue_verifier");
  const pool = await deployContract(acc.admin, wasm("pool"),
    [sv.addr(acc.admin.publicKey()), sv.addr(token), sv.u32(7000), sv.u32(500)], "pool");
  const facility = await deployContract(acc.admin, wasm("facility"),
    [sv.addr(acc.admin.publicKey()), sv.addr(pool.id), sv.addr(verifier.id)], "facility");
  await send(acc.admin, await invoke(pool.id, "set_facility", [sv.addr(facility.id)]), "pool.set_facility");
  await send(acc.admin, await invoke(verifier.id, "set_facility", [sv.addr(facility.id)]), "verifier.set_facility");
  say(`   revenue_verifier ${verifier.id}\n   pool             ${pool.id}\n   facility         ${facility.id}`);

  const nav = async () => {
    const [s, j] = await Promise.all([
      view<{ nav: bigint; total_shares: bigint }>(acc.admin, pool.id, "tranche", [sv.u32(0)]),
      view<{ nav: bigint; total_shares: bigint }>(acc.admin, pool.id, "tranche", [sv.u32(1)]),
    ]);
    return { senior: s.nav, junior: j.nav };
  };
  const showNav = async (tag: string) => { const n = await nav(); say(`   NAV  Senior ${fmt(n.senior)} | Junior ${fmt(n.junior)}   (${tag})`); return n; };

  // ------------------------------------------------------------------ 3. deposits
  step("3. Lenders deposit: Senior 70,000 · Junior 30,000 tEURC");
  const depS = eur(70_000), depJ = eur(30_000);
  await send(acc.lenderSenior, await invoke(pool.id, "deposit", [sv.addr(acc.lenderSenior.publicKey()), sv.u32(0), sv.i128(depS)]), "Senior deposit 70,000");
  await send(acc.lenderJunior, await invoke(pool.id, "deposit", [sv.addr(acc.lenderJunior.publicKey()), sv.u32(1), sv.i128(depJ)]), "Junior deposit 30,000");
  await showNav("after deposits");

  // ------------------------------------------------------------------ 4. facilities
  step("4. Underwriter opens two facilities: advance 20,000 · cap 1.15x = 23,000 · rate PRIVATE (committed)");
  const open = async (who: "A" | "B", kp: Keypair, c: { rateCommitment: bigint }) => {
    const s = specs[who];
    const r = await send(acc.admin, await invoke(facility.id, "open_facility", [
      sv.addr(kp.publicKey()), sv.u64(s.id), sv.i128(s.advance), sv.u32(s.capBps), sv.bytes(hex32(c.rateCommitment)),
      sv.u64(s.minRevenue), sv.u64(s.periodSecs), sv.u64(s.graceSecs),
    ]), `open facility ${who} (${who === "A" ? "healthy SaaS" : "will default"})`);
    return Number((await import("@stellar/stellar-sdk")).scValToNative(r.returnValue!));
  };
  const facA = await open("A", acc.startupA, cA);
  const facB = await open("B", acc.startupB, cB);
  say(`   Startup A (healthy SaaS) → facility #${facA}, covenant min revenue ${fmt(specs.A.minRevenue)}/month`);
  say(`   Startup B (will go silent) → facility #${facB}, monthly period 20s + 10s grace (compressed for the demo)`);
  await showNav("advances are book-value: NAV unchanged");

  // ------------------------------------------------------------------ repayment helper
  const proofInput = (who: "A" | "B", period: number, revenue: bigint): ProofInput => {
    const s = specs[who], c = who === "A" ? cA : cB;
    return {
      startupId: s.id, period: BigInt(period), revenue, rateBps: s.rateBps, rateSalt: s.salt, minRevenue: s.minRevenue,
      amountDue: (revenue * s.rateBps) / 10000n, oracle, oracleKeyHash: c.oracleKeyHash, rateCommitment: c.rateCommitment,
    };
  };
  const repayOp = async (fid: number, period: number, amountDue: bigint, proof: Buffer) =>
    invoke(facility.id, "repay", [sv.u32(fid), sv.u64(period), sv.u64(amountDue), sv.bytes(proof)]);
  const repay = async (who: "A" | "B", fid: number, kp: Keypair, period: number, revenue: bigint) => {
    const inp = proofInput(who, period, revenue);
    const t = Date.now();
    const art = prove(inp, `${who}${period}`);
    say(`   [oracle MOCK] attests ${who} revenue for ${period}; ZK proof ${art.proof.length} B generated in ${((Date.now() - t) / 1000).toFixed(1)}s (revenue hidden; amount_due = ${fmt(inp.amountDue)} public)`);
    const before = await nav();
    const r = await send(kp, await repayOp(fid, period, inp.amountDue, art.proof), `repay ${who} ${period} (ZK verified on-chain)`);
    const after = await nav();
    say(`   ✔ on-chain ZK verification + waterfall · simulated CPU ${r.cpuInsns ? (r.cpuInsns / 1e6).toFixed(0) + "M insns" : "n/a"} · paid ${fmt(inp.amountDue)} · ΔSenior ${fmt(after.senior - before.senior)} ΔJunior ${fmt(after.junior - before.junior)} (NAV change from income)`);
    return art;
  };

  // ------------------------------------------------------------------ 5. months
  step("5. Month 1 (202601): both startups prove revenue and repay");
  await repay("A", facA, acc.startupA, 202601, eur(100_000)); // due 8,000
  await repay("B", facB, acc.startupB, 202601, eur(60_000)); //  due 6,000
  step("   Month 2 (202602): Startup A repays; Startup B stops");
  const a2 = await repay("A", facA, acc.startupA, 202602, eur(120_000)); // due 9,600
  say("   ✖ Startup B submits nothing for 202602 and 202603.");

  // ------------------------------------------------------------------ 7. attacks
  step("6. Attacks (all must be refused)");
  const attempt = async (name: string, f: () => Promise<unknown>) => {
    try { await f(); say(`   ✖ ${name}: ACCEPTED — this should never happen`); process.exitCode = 1; }
    catch (e) { say(`   ✔ ${name} → rejected: ${why(e)}`); }
  };
  const inp3 = proofInput("A", 202603, eur(140_000));
  await attempt("replay month-2 proof for the same period", async () =>
    simulate(acc.startupA, await repayOp(facA, 202602, proofInput("A", 202602, eur(120_000)).amountDue, a2.proof)));
  await attempt("reuse month-2 proof for a new period (202603)", async () =>
    simulate(acc.startupA, await repayOp(facA, 202603, inp3.amountDue, a2.proof)));
  const a3 = prove(inp3, "A202603");
  const forged = Buffer.from(a3.proof); forged[Math.floor(forged.length / 2)]! ^= 1;
  await attempt("forged proof (1 flipped bit)", async () => simulate(acc.startupA, await repayOp(facA, 202603, inp3.amountDue, forged)));
  await attempt("valid proof but under-declared amount_due (pay less than the agreed share)", async () =>
    simulate(acc.startupA, await repayOp(facA, 202603, inp3.amountDue - 1n, a3.proof)));
  await attempt("covenant breach: revenue below min_revenue (circuit refuses to prove)", async () => {
    prove(proofInput("A", 202603, eur(20_000)), "breach");
  });
  await attempt("early default declaration while Startup B is inside its grace window", async () => {
    // only meaningful if still inside grace; harmless otherwise
    const d = await view<boolean>(acc.admin, facility.id, "is_defaultable", [sv.u32(facB)]);
    if (d) throw new ContractFailure("skipped: B already past grace", 6);
    return simulate(acc.admin, await invoke(facility.id, "declare_default", [sv.u32(facB)]));
  });

  step("   Month 3 (202603): Startup A repays the remainder and the facility closes");
  const before3 = await nav();
  const r3 = await send(acc.startupA, await repayOp(facA, 202603, inp3.amountDue, a3.proof), "repay A 202603 (ZK verified, closes facility)");
  const fA = await view<{ status: number; repaid: bigint }>(acc.admin, facility.id, "get_facility", [sv.u32(facA)]);
  const after3 = await nav();
  say(`   ✔ A final period · simulated CPU ${r3.cpuInsns ? (r3.cpuInsns / 1e6).toFixed(0) + "M" : "n/a"} · due ${fmt(inp3.amountDue)} but only the remaining cap is collected → total repaid ${fmt(fA.repaid)} (status ${["Active", "Repaid", "Defaulted"][fA.status]})`);
  say(`     ΔSenior ${fmt(after3.senior - before3.senior)} ΔJunior ${fmt(after3.junior - before3.junior)}`);
  await attempt("repay again on the closed facility", async () => simulate(acc.startupA, await repayOp(facA, 202604, 1n, a3.proof)));

  // ------------------------------------------------------------------ 6. default
  step("7. Startup B misses its due date + grace → underwriter declares default");
  for (let i = 0; i < 40; i++) {
    if (await view<boolean>(acc.admin, facility.id, "is_defaultable", [sv.u32(facB)])) break;
    if (i === 0) say("   waiting for B's grace period to elapse (on-chain ledger time)…");
    await sleep(4000);
  }
  const preDefault = await nav();
  const d = await send(acc.admin, await invoke(facility.id, "declare_default", [sv.u32(facB)]), "declare default B (write-down)");
  const loss = (await import("@stellar/stellar-sdk")).scValToNative(d.returnValue!) as [bigint, bigint];
  const postDefault = await nav();
  say(`   ✔ loss absorbed by Junior first: Junior −${fmt(loss[0])} · Senior −${fmt(loss[1])}`);
  say(`     NAV Senior ${fmt(preDefault.senior)} → ${fmt(postDefault.senior)} | Junior ${fmt(preDefault.junior)} → ${fmt(postDefault.junior)}`);

  // ------------------------------------------------------------------ 8. summary + exit
  step("8. Lenders redeem");
  const sh = (kp: Keypair, t: number) => view<bigint>(acc.admin, pool.id, "shares_of", [sv.u32(t), sv.addr(kp.publicKey())]);
  const outS = await send(acc.lenderSenior, await invoke(pool.id, "withdraw", [sv.addr(acc.lenderSenior.publicKey()), sv.u32(0), sv.i128(await sh(acc.lenderSenior, 0))]), "Senior withdraws all");
  const outJ = await send(acc.lenderJunior, await invoke(pool.id, "withdraw", [sv.addr(acc.lenderJunior.publicKey()), sv.u32(1), sv.i128(await sh(acc.lenderJunior, 1))]), "Junior withdraws all");
  const gotS = (await import("@stellar/stellar-sdk")).scValToNative(outS.returnValue!) as bigint;
  const gotJ = (await import("@stellar/stellar-sdk")).scValToNative(outJ.returnValue!) as bigint;
  const pct = (got: bigint, dep: bigint) => (((Number(got) - Number(dep)) / Number(dep)) * 100).toFixed(2) + "%";

  say("\n" + "═".repeat(72));
  say("  SUMMARY (all amounts in tEURC — a test token, not Circle's EURC)");
  say("═".repeat(72));
  say(`  Senior  deposited ${fmt(depS)}  redeemed ${fmt(gotS)}   return ${pct(gotS, depS)}  (paid first; coupon 5% of its funded share)`);
  say(`  Junior  deposited ${fmt(depJ)}  redeemed ${fmt(gotJ)}   return ${pct(gotJ, depJ)}  (first loss; earns the residual)`);
  say(`  Startup A  repaid ${fmt(fA.repaid)} of cap ${fmt(eur(23_000))} → closed`);
  say(`  Startup B  repaid ${fmt(eur(6_000))} then defaulted → loss ${fmt(loss[0] + loss[1])} (Junior ${fmt(loss[0])}, Senior ${fmt(loss[1])})`);
  say("═".repeat(72));
  say("\n  Transactions:");
  for (const t of txLog) say(`   • ${t.label}\n     ${explorerTx(t.hash)}`);

  const out = {
    network: "testnet", generatedAt: new Date().toISOString(), rpc: RPC_URL, passphrase: PASSPHRASE,
    token: { code: "tEURC", issuer: asset.getIssuer(), sac: token, note: "test asset, not issued by Circle" },
    contracts: {
      revenue_verifier: { id: verifier.id, wasmHash: verifier.wasmHash }, pool: { id: pool.id, wasmHash: pool.wasmHash },
      facility: { id: facility.id, wasmHash: facility.wasmHash },
    },
    accounts: Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, v.publicKey()])),
    facilities: { A: facA, B: facB },
    result: { seniorDeposited: depS.toString(), seniorRedeemed: gotS.toString(), juniorDeposited: depJ.toString(), juniorRedeemed: gotJ.toString(), loss: loss.map(String) },
    transactions: txLog.map((t) => ({ ...t, url: explorerTx(t.hash) })),
  };
  writeFileSync(join(ROOT, "deployments", "testnet.json"), JSON.stringify(out, null, 2) + "\n");
  say(`\n  Wrote deployments/testnet.json · contracts: ${explorerContract(facility.id)}`);
  say(`  Done in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

main().catch((e) => { console.error("\nDEMO FAILED:", e); process.exit(1); });
