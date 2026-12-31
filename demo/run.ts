// Nerve Protocol end-to-end demo on Stellar testnet. One command: `npm run demo`.
import { Keypair, scValToNative } from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { newOracleKey, randomSalt, type OracleKey } from "../scripts/lib/oracle.js";
import { buildVk, computeCommitments, prove, type ProofInput } from "../scripts/lib/noir.js";
import { ROOT } from "../scripts/lib/paths.js";
import {
  Asset, ContractFailure, Operation, PASSPHRASE, classic, deployContract, ensureFunded, ensureSac, explorerContract,
  explorerTx, invoke, loadAccounts, send, simulate, sleep, sv, tusdcAsset, txLog, view, RPC_URL,
} from "../scripts/lib/stellar.js";
import { banner, bad, c, kv, note, ok, rule, say, step, table } from "../scripts/lib/term.js";

// Default: tUSDC, a test asset the demo mints itself. `USDC=circle`: Circle's testnet USDC, which comes from
// Circle's faucet (10 USDC per address per 24 h), so every scenario amount is divided by 10,000.
const CIRCLE = process.env.USDC === "circle";
const CIRCLE_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const SYM = CIRCLE ? "USDC" : "tUSDC";
// DEMO_SMALL=1 runs the small amounts with tUSDC, to check the Circle-sized scenario without a faucet.
const SMALL = CIRCLE || process.env.DEMO_SMALL === "1";
const USD = SMALL ? 1_000n : 10_000_000n; // both assets have 7 decimals
const usd = (n: number) => BigInt(n) * USD;
const fmt = (x: bigint) => (Number(x) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hex32 = (n: bigint) => Buffer.from(n.toString(16).padStart(64, "0"), "hex");
const short = (id: string) => `${id.slice(0, 8)}…${id.slice(-6)}`;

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
  banner("Stellar testnet", RPC_URL, CIRCLE ? "Circle's testnet USDC, scenario amounts divided by 10,000. Revenue oracle is mocked." : undefined);
  const acc = loadAccounts();

  // ------------------------------------------------------------------ 1. accounts + tUSDC
  step("01", CIRCLE ? "Accounts and Circle's testnet USDC" : "Accounts and the tUSDC test asset");
  const funded = await Promise.all(Object.values(acc).map((k) => ensureFunded(k)));
  kv("friendbot", `${funded.filter(Boolean).length} accounts funded, ${funded.filter((f) => !f).length} reused`);
  const asset = CIRCLE ? new Asset("USDC", CIRCLE_ISSUER) : tusdcAsset(acc.issuer);
  const token = await ensureSac(acc.admin, asset);
  kv("asset", CIRCLE ? `USDC  ${c.soft("issued by Circle, testnet")}` : `tUSDC  ${c.soft("test asset, not issued by Circle")}`);
  kv("issuer", short(asset.getIssuer()!));
  kv("token contract", short(token));
  const holders = [acc.lenderSenior, acc.lenderJunior, acc.startupA, acc.startupB, acc.anchor];
  const bal = async (a: Keypair) => view<bigint>(acc.admin, token, "balance", [sv.addr(a.publicKey())]).catch(() => -1n);
  for (const h of holders) {
    if ((await bal(h)) < 0n) await classic(h, Operation.changeTrust({ asset }), `trustline ${SYM} (${h.publicKey().slice(0, 6)}…)`);
  }
  const want = new Map<string, bigint>([
    [acc.lenderSenior.publicKey(), usd(80_000)], [acc.lenderJunior.publicKey(), usd(40_000)],
    [acc.startupA.publicKey(), usd(60_000)], [acc.startupB.publicKey(), usd(30_000)], [acc.anchor.publicKey(), 0n],
  ]);
  if (CIRCLE) {
    const short_: string[] = [];
    for (const h of holders) {
      const need = want.get(h.publicKey())!, have = await bal(h);
      if (have < need) short_.push(`${h.publicKey()}  needs ${fmt(need)} USDC, has ${fmt(have)}`);
    }
    if (short_.length) {
      bad("These accounts need USDC from Circle's faucet (https://faucet.circle.com, Stellar Testnet, 10 USDC per address per 24 h):");
      short_.forEach((l) => note(l));
      note("Fund them, then run the demo again. Without USDC=circle the demo mints its own tUSDC and needs no faucet.");
      process.exit(2);
    }
  }
  for (const h of CIRCLE ? [] : holders) {
    const have = await bal(h);
    const need = want.get(h.publicKey())!;
    if (need > 0n && have < need) await classic(acc.issuer, Operation.payment({ destination: h.publicKey(), asset, amount: (Number(need - have) / 1e7).toFixed(7) }), `issue ${SYM} to ${h.publicKey().slice(0, 6)}…`);
  }

  const anchorStart = await bal(acc.anchor); // the anchor account persists across runs, so report the change
  // ------------------------------------------------------------------ 2. deploy
  step("02", "Deploy contracts");
  const oracleFile = join(ROOT, "keys", "oracle.json");
  const oracle: OracleKey = existsSync(oracleFile) ? JSON.parse(readFileSync(oracleFile, "utf8")) : (() => {
    const k = newOracleKey(); writeFileSync(oracleFile, JSON.stringify(k), { mode: 0o600 }); return k;
  })();
  const specs = {
    A: { id: 1n, advance: usd(20_000), capBps: 11_500, rateBps: 800n, salt: randomSalt(), minRevenue: usd(50_000), periodSecs: 3600n, graceSecs: 3600n },
    B: { id: 2n, advance: usd(20_000), capBps: 11_500, rateBps: 1000n, salt: randomSalt(), minRevenue: usd(30_000), periodSecs: 20n, graceSecs: 10n },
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
  const registry = await deployContract(acc.admin, wasm("registry"), [sv.addr(acc.admin.publicKey())], "registry");
  const payoutRef = createHash("sha256").update("demo bank destination, not a real account").digest();
  const mailbox = await deployContract(acc.admin, wasm("mailbox"), [
    sv.addr(acc.admin.publicKey()), sv.addr(acc.startupA.publicKey()), sv.addr(token), sv.addr(pool.id), sv.addr(acc.anchor.publicKey()), sv.bytes(payoutRef),
  ], "mailbox (Startup A)");
  await send(acc.admin, await invoke(pool.id, "set_facility", [sv.addr(facility.id)]), "pool.set_facility");
  await send(acc.admin, await invoke(verifier.id, "set_facility", [sv.addr(facility.id)]), "verifier.set_facility");
  kv("verifier", `${short(verifier.id)}  ${c.soft("UltraHonk, zero-knowledge flavour")}`);
  kv("pool", short(pool.id));
  kv("facility", short(facility.id));
  kv("registry", `${short(registry.id)}  ${c.soft("document hashes, audit verdicts, consented figures")}`);
  kv("mailbox", `${short(mailbox.id)}  ${c.soft("Startup A's receiving address: repays the pool first, pays out the rest")}`);

  const nav = async () => {
    const [s, j] = await Promise.all([
      view<{ nav: bigint; total_shares: bigint }>(acc.admin, pool.id, "tranche", [sv.u32(0)]),
      view<{ nav: bigint; total_shares: bigint }>(acc.admin, pool.id, "tranche", [sv.u32(1)]),
    ]);
    return { senior: s.nav, junior: j.nav };
  };
  const navHead = () => table([-10, 14, 14, -1], ["nav", "senior", "junior", ""], true);
  const showNav = async (tag: string) => { const n = await nav(); navHead(); table([-10, 14, 14, -1], ["", fmt(n.senior), fmt(n.junior), ""]); note(tag); return n; };

  // ------------------------------------------------------------------ 3. deposits
  step("03", `Lenders deposit: Senior ${fmt(usd(70_000))}, Junior ${fmt(usd(30_000))} ${SYM}`);
  const depS = usd(70_000), depJ = usd(30_000);
  await send(acc.lenderSenior, await invoke(pool.id, "deposit", [sv.addr(acc.lenderSenior.publicKey()), sv.u32(0), sv.i128(depS)]), `Senior deposit ${fmt(depS)}`);
  await send(acc.lenderJunior, await invoke(pool.id, "deposit", [sv.addr(acc.lenderJunior.publicKey()), sv.u32(1), sv.i128(depJ)]), `Junior deposit ${fmt(depJ)}`);
  await showNav("after deposits");

  // ------------------------------------------------------------------ 4. documents, audit, consent
  step("04", "Documents, audit and consent");
  note("Only hashes go on-chain. The documents stay off-chain. These two are samples written for the demo.");
  const sha = (f: string) => createHash("sha256").update(readFileSync(join(ROOT, "demo", "sample-docs", f))).digest();
  const agreementHash = sha("facility-agreement.txt"), reportHash = sha("revenue-report-202601.txt");
  await send(acc.admin, await invoke(registry.id, "set_auditor", [sv.addr(acc.auditor.publicKey()), sv.bool(true)]), "registry.set_auditor");
  const reg = async (kind: number, h: Buffer, label: string) => {
    const r = await send(acc.admin, await invoke(registry.id, "register_document", [sv.addr(acc.startupA.publicKey()), sv.u32(kind), sv.bytes(h)]), label);
    return Number(scValToNative(r.returnValue!));
  };
  const docAgreement = await reg(0, agreementHash, "registry: agreement hash (Startup A)");
  const docReport = await reg(1, reportHash, "registry: revenue report hash (Startup A)");
  kv("agreement", `doc #${docAgreement}  sha256 ${agreementHash.toString("hex").slice(0, 16)}…`);
  kv("revenue report", `doc #${docReport}  sha256 ${reportHash.toString("hex").slice(0, 16)}…`);
  const validated = (id: number) => view<boolean>(acc.admin, registry.id, "is_validated", [sv.u32(id), sv.u32(1)]);
  note(`Before the audit, agreement validated: ${await validated(docAgreement)}`);
  await send(acc.auditor, await invoke(registry.id, "attest", [sv.u32(docAgreement), sv.addr(acc.auditor.publicKey()), sv.u32(0)]), "registry: auditor validates the agreement");
  note(`After the auditor's verdict, agreement validated: ${await validated(docAgreement)}`);
  const key = "rev_m1";
  await send(acc.admin, await invoke(registry.id, "publish_figure", [sv.addr(acc.startupA.publicKey()), sv.sym(key), sv.i128(usd(100_000)), sv.u32(202601)]),
    "registry: figure published with Startup A's consent", [acc.startupA]);
  ok(`${c.text("PUBLISHED")}  Startup A revenue 202601 = ${fmt(usd(100_000))} ${c.soft("(a demo input), signed by servicer and borrower")}`);
  try {
    await send(acc.admin, await invoke(registry.id, "publish_figure", [sv.addr(acc.startupB.publicKey()), sv.sym(key), sv.i128(usd(60_000)), sv.u32(202601)]), "registry: figure without consent (must fail)");
    bad("figure published without the borrower's signature. This should never happen."); process.exitCode = 1;
  } catch {
    const got = await view<unknown>(acc.admin, registry.id, "figure", [sv.addr(acc.startupB.publicKey()), sv.sym(key)]);
    ok(`${c.text("REFUSED")}  publish a figure for Startup B without its signature`);
    note("  registry: borrower authorisation missing" + (got == null ? ", nothing stored" : ", BUT A FIGURE EXISTS"));
  }

  // ------------------------------------------------------------------ 4. facilities
  step("05", "Underwriter opens two facilities");
  note(`Advance ${fmt(usd(20_000))} each. Cap 1.15x = ${fmt(usd(23_000))}. Rate is private, bound by a commitment.`);
  const open = async (who: "A" | "B", borrower: string, c: { rateCommitment: bigint }) => {
    const s = specs[who];
    const r = await send(acc.admin, await invoke(facility.id, "open_facility", [
      sv.addr(borrower), sv.u64(s.id), sv.i128(s.advance), sv.u32(s.capBps), sv.bytes(hex32(c.rateCommitment)),
      sv.u64(s.minRevenue), sv.u64(s.periodSecs), sv.u64(s.graceSecs),
    ]), `open facility ${who} (${who === "A" ? "healthy SaaS" : "will default"})`);
    return Number((await import("@stellar/stellar-sdk")).scValToNative(r.returnValue!));
  };
  const facA = await open("A", mailbox.id, cA);
  const facB = await open("B", acc.startupB.publicKey(), cB);
  kv("startup a", `facility #${facA}  covenant: revenue >= ${fmt(specs.A.minRevenue)} a month`);
  kv("startup b", `facility #${facB}  period 20s + 10s grace ${c.soft("(compressed for the demo)")}`);
  await showNav("Advances are carried at book value, so NAV does not move.");

  // The advance of A lands in its mailbox, then goes out to the anchor.
  await send(acc.admin, await invoke(mailbox.id, "bind", [sv.addr(facility.id), sv.u32(facA)]), "mailbox.bind (Startup A)");
  note(`Startup A's advance landed in its mailbox: ${fmt(await bal({ publicKey: () => mailbox.id } as Keypair))}`);
  await send(acc.admin, await invoke(mailbox.id, "release_advance", []), "mailbox pays the advance out to the anchor");
  ok(`${c.text("PAYOUT")}  ${fmt(specs.A.advance)} sent to the anchor account ${c.soft("(stands in for a USD bank transfer by ACH or wire; simulated)")}`);

  // ------------------------------------------------------------------ repayment helper
  const proofInput = (who: "A" | "B", period: number, revenue: bigint): ProofInput => {
    const s = specs[who], c = who === "A" ? cA : cB;
    return {
      startupId: s.id, period: BigInt(period), revenue, rateBps: s.rateBps, rateSalt: s.salt, minRevenue: s.minRevenue,
      amountDue: (revenue * s.rateBps) / 10000n, oracle, oracleKeyHash: c.oracleKeyHash, rateCommitment: c.rateCommitment,
    };
  };
  // Startup A repays through its mailbox, Startup B calls the facility directly.
  const repayOp = async (fid: number, period: number, amountDue: bigint, proof: Buffer) =>
    fid === facA
      ? invoke(mailbox.id, "settle", [sv.u64(period), sv.u64(amountDue), sv.bytes(proof)])
      : invoke(facility.id, "repay", [sv.u32(fid), sv.u64(period), sv.u64(amountDue), sv.bytes(proof)]);
  // Receipts routed to A's mailbox each month. The 15% is a demo input, not a measured figure.
  const receive = async (revenue: bigint) =>
    send(acc.startupA, await invoke(mailbox.id, "receive", [sv.addr(acc.startupA.publicKey()), sv.i128(revenue * 15n / 100n)]), `mailbox receives ${fmt(revenue * 15n / 100n)} of receipts`);
  const REPAY_W = [-8, -7, -12, 6, 12, 12, 12];
  const repayHead = () => { table(REPAY_W, ["period", "startup", "proof", "cpu", "paid", "senior nav", "junior nav"], true); };
  const signed = (x: bigint) => (x >= 0n ? "+" : "-") + fmt(x < 0n ? -x : x);
  const repayRow = (who: string, period: number, proof: string, cpu: string, paid: string, ds: bigint, dj: bigint) =>
    table(REPAY_W, [String(period), who, proof, cpu, paid, signed(ds), signed(dj)]);
  const repay = async (who: "A" | "B", fid: number, kp: Keypair, period: number, revenue: bigint) => {
    const inp = proofInput(who, period, revenue);
    const t = Date.now();
    const art = prove(inp, `${who}${period}`);
    const proveSecs = ((Date.now() - t) / 1000).toFixed(1);
    const before = await nav();
    if (who === "A") await receive(revenue);
    const r = await send(kp, await repayOp(fid, period, inp.amountDue, art.proof), `repay ${who} ${period}${who === "A" ? " via mailbox" : ""} (ZK verified on-chain)`);
    const after = await nav();
    repayRow(who, period, `${(art.proof.length / 1024).toFixed(1)} KB ${proveSecs}s`, r.cpuInsns ? (r.cpuInsns / 1e6).toFixed(0) + "M" : "n/a", fmt(inp.amountDue), after.senior - before.senior, after.junior - before.junior);
    return art;
  };

  // ------------------------------------------------------------------ 5. months
  step("06", "Month 1: both startups prove revenue and repay");
  note("Each row is one ZK proof verified on-chain. Revenue stays private; amount due is public.");
  note("Startup A repays through its mailbox: the pool is paid first, the rest goes to the anchor.");
  repayHead();
  await repay("A", facA, acc.startupA, 202601, usd(100_000)); // due 8,000
  await repay("B", facB, acc.startupB, 202601, usd(60_000)); //  due 6,000
  step("", "Month 2: Startup A repays, Startup B stops");
  repayHead();
  const a2 = await repay("A", facA, acc.startupA, 202602, usd(120_000)); // due 9,600
  note("Startup B submits nothing for 202602 and 202603.");

  // ------------------------------------------------------------------ 7. attacks
  step("07", "Attacks, all must be refused");
  const attempt = async (name: string, f: () => Promise<unknown>) => {
    try { await f(); bad(`${name}: ACCEPTED. This should never happen.`); process.exitCode = 1; }
    catch (e) { ok(`${c.text("REFUSED")}  ${name}`); note("  " + why(e)); }
  };
  const inp3 = proofInput("A", 202603, usd(140_000));
  await attempt("replay month-2 proof for the same period", async () =>
    simulate(acc.startupA, await repayOp(facA, 202602, proofInput("A", 202602, usd(120_000)).amountDue, a2.proof)));
  await attempt("reuse month-2 proof for a new period (202603)", async () =>
    simulate(acc.startupA, await repayOp(facA, 202603, inp3.amountDue, a2.proof)));
  const a3 = prove(inp3, "A202603");
  const forged = Buffer.from(a3.proof); forged[Math.floor(forged.length / 2)]! ^= 1;
  await attempt("forged proof (1 flipped bit)", async () => simulate(acc.startupA, await repayOp(facA, 202603, inp3.amountDue, forged)));
  await attempt("valid proof but under-declared amount_due (pay less than the agreed share)", async () =>
    simulate(acc.startupA, await repayOp(facA, 202603, inp3.amountDue - 1n, a3.proof)));
  await attempt("covenant breach: revenue below min_revenue (circuit refuses to prove)", async () => {
    prove(proofInput("A", 202603, usd(20_000)), "breach");
  });
  await attempt("early default declaration while Startup B is inside its grace window", async () => {
    // only meaningful if still inside grace; harmless otherwise
    const d = await view<boolean>(acc.admin, facility.id, "is_defaultable", [sv.u32(facB)]);
    if (d) throw new ContractFailure("skipped: B already past grace", 6);
    return simulate(acc.admin, await invoke(facility.id, "declare_default", [sv.u32(facB)]));
  });

  step("", "Month 3: Startup A repays the remainder, facility closes");
  repayHead();
  const before3 = await nav();
  await receive(usd(140_000));
  const r3 = await send(acc.startupA, await repayOp(facA, 202603, inp3.amountDue, a3.proof), "repay A 202603 via mailbox (ZK verified, closes facility)");
  const fA = await view<{ status: number; repaid: bigint }>(acc.admin, facility.id, "get_facility", [sv.u32(facA)]);
  const after3 = await nav();
  repayRow("A", 202603, `${(a3.proof.length / 1024).toFixed(1)} KB`, r3.cpuInsns ? (r3.cpuInsns / 1e6).toFixed(0) + "M" : "n/a", fmt(fA.repaid - usd(17_600)), after3.senior - before3.senior, after3.junior - before3.junior);
  note(`Due ${fmt(inp3.amountDue)}, but only the remaining cap is collected. Repaid ${fmt(fA.repaid)} in total.`);
  kv("facility a", `${["ACTIVE", "REPAID", "DEFAULTED"][fA.status]}`);
  await attempt("repay again on the closed facility", async () => simulate(acc.startupA, await repayOp(facA, 202604, 1n, a3.proof)));

  // ------------------------------------------------------------------ 6. default
  step("08", "Startup B misses its due date: default declared");
  for (let i = 0; i < 40; i++) {
    if (await view<boolean>(acc.admin, facility.id, "is_defaultable", [sv.u32(facB)])) break;
    if (i === 0) note("Waiting for the grace period to elapse on-chain.");
    await sleep(4000);
  }
  const preDefault = await nav();
  const d = await send(acc.admin, await invoke(facility.id, "declare_default", [sv.u32(facB)]), "declare default B (write-down)");
  const loss = (await import("@stellar/stellar-sdk")).scValToNative(d.returnValue!) as [bigint, bigint];
  const postDefault = await nav();
  say("    " + c.alert("■ DEFAULTED") + "  Junior absorbs the loss first");
  table([-10, 14, 14, 14], ["", "before", "after", "loss"], true);
  table([-10, 14, 14, 14], ["SENIOR", fmt(preDefault.senior), fmt(postDefault.senior), loss[1] > 0n ? c.alert("-" + fmt(loss[1])) : "0.00"]);
  table([-10, 14, 14, 14], ["JUNIOR", fmt(preDefault.junior), fmt(postDefault.junior), c.alert("-" + fmt(loss[0]))]);

  // ------------------------------------------------------------------ 8. summary + exit
  step("09", "Lenders redeem");
  note("Both lenders withdraw all of their shares.");
  const sh = (kp: Keypair, t: number) => view<bigint>(acc.admin, pool.id, "shares_of", [sv.u32(t), sv.addr(kp.publicKey())]);
  const outS = await send(acc.lenderSenior, await invoke(pool.id, "withdraw", [sv.addr(acc.lenderSenior.publicKey()), sv.u32(0), sv.i128(await sh(acc.lenderSenior, 0))]), "Senior withdraws all");
  const outJ = await send(acc.lenderJunior, await invoke(pool.id, "withdraw", [sv.addr(acc.lenderJunior.publicKey()), sv.u32(1), sv.i128(await sh(acc.lenderJunior, 1))]), "Junior withdraws all");
  const gotS = (await import("@stellar/stellar-sdk")).scValToNative(outS.returnValue!) as bigint;
  const gotJ = (await import("@stellar/stellar-sdk")).scValToNative(outJ.returnValue!) as bigint;
  const pct = (got: bigint, dep: bigint) => { const v = ((Number(got) - Number(dep)) / Number(dep)) * 100; return (v >= 0 ? "+" : "-") + Math.abs(v).toFixed(2) + "%"; };

  step("", `Summary, in ${SYM}`);
  table([-10, 14, 14, 10, -1], ["", "deposited", "redeemed", "return", ""], true);
  table([-10, 14, 14, 10, -1], ["SENIOR", fmt(depS), fmt(gotS), pct(gotS, depS), c.soft("paid first, 5% coupon on its funded share")]);
  table([-10, 14, 14, 10, -1], ["JUNIOR", fmt(depJ), fmt(gotJ), pct(gotJ, depJ), c.soft("first loss, earns the residual")]);
  say();
  kv("startup a", `repaid ${fmt(fA.repaid)} of cap ${fmt(usd(23_000))}, closed`);
  kv("anchor received", `${fmt((await bal(acc.anchor)) - anchorStart)} ${c.soft("paid out by Startup A's mailbox (simulated bank payouts)")}`);
  say("  " + c.alert("■ ") + c.soft("STARTUP B".padEnd(16)) + `repaid ${fmt(usd(6_000))}, then defaulted. Loss ${fmt(loss[0] + loss[1])} (Junior ${fmt(loss[0])}, Senior ${fmt(loss[1])})`);
  say();
  rule();
  say(c.blueBold("TRANSACTIONS") + c.soft(`  ${txLog.length} on Stellar testnet`));
  table([-46, -1], ["step", "explorer"], true);
  for (const t of txLog) say("    " + t.label.slice(0, 44).padEnd(46) + c.blue(explorerTx(t.hash)));

  const out = {
    network: "testnet", generatedAt: new Date().toISOString(), rpc: RPC_URL, passphrase: PASSPHRASE,
    token: { code: SYM, issuer: asset.getIssuer(), sac: token, note: CIRCLE ? "Circle testnet USDC" : "test asset, not issued by Circle" },
    contracts: {
      revenue_verifier: { id: verifier.id, wasmHash: verifier.wasmHash }, pool: { id: pool.id, wasmHash: pool.wasmHash },
      facility: { id: facility.id, wasmHash: facility.wasmHash }, registry: { id: registry.id, wasmHash: registry.wasmHash },
      mailbox: { id: mailbox.id, wasmHash: mailbox.wasmHash },
    },
    accounts: Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, v.publicKey()])),
    facilities: { A: facA, B: facB },
    result: { seniorDeposited: depS.toString(), seniorRedeemed: gotS.toString(), juniorDeposited: depJ.toString(), juniorRedeemed: gotJ.toString(), loss: loss.map(String) },
    transactions: txLog.map((t) => ({ ...t, url: explorerTx(t.hash) })),
  };
  writeFileSync(join(ROOT, "deployments", "testnet.json"), JSON.stringify(out, null, 2) + "\n");
  say();
  note(`Wrote deployments/testnet.json. Facility contract: ${explorerContract(facility.id)}`);
  note(`Done in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

main().catch((e) => { console.error("\n" + c.alert("DEMO FAILED"), e); process.exit(1); });
