// Optional extra: a confidential tUSDC for lender payouts. Run with `npm run confidential`.
//
// What this is: OpenZeppelin's `stellar-confidential` token (developer preview, testnet) wrapped around tUSDC.
// A lender moves proceeds into it, sends them to another lender with the amount hidden in a Pedersen commitment,
// and withdraws back to public tUSDC. Every step carries an UltraHonk proof verified on-chain.
//
// What this is NOT: it is not wired into the pool or the facilities (the waterfall needs plain amounts), and the
// verifier OpenZeppelin ships today accepts only non-zero-knowledge proofs, so privacy is NOT guaranteed yet.
// The contracts are the shared testnet deployment from brozorec/stellar-confidential-token-demo.
import { Keypair, Operation } from "@stellar/stellar-sdk";
import { createRequire } from "node:module";
import { join } from "node:path";
import { ROOT } from "./lib/paths.js";
import {
  ChainClient, CircuitProver, MemoryStore, StateEngine, addressToField, buildRegisterWitness, buildTransferWitness,
  buildWithdrawWitness, deriveKeys, keypairSigner, randomScalar, submitDeposit, submitMerge, submitRegister,
  submitTransfer, submitWithdraw, type KeyPair, type Point,
} from "stellar-confidential-token-sdk";
import { loadCircuit } from "stellar-confidential-token-sdk/proving/artifacts";
import { banner, c, kv, note, ok, step } from "./lib/term.js";
import {
  PASSPHRASE, RPC_URL, classic, ensureFunded, ensureSac, explorerContract, explorerTx, loadAccounts, server, tusdcAsset, txLog, view, sv,
} from "./lib/stellar.js";

// The confidential SDK bundles its own stellar-sdk (14.x); its ScVal types must come from that copy.
const sdk14 = createRequire(join(ROOT, "node_modules", "stellar-confidential-token-sdk", "package.json"))("@stellar/stellar-sdk") as typeof import("@stellar/stellar-sdk");

// Shared OpenZeppelin demo deployment on testnet (stellar-confidential v0.9.0-rc.1), not ours.
const OZ = {
  factory: "CA5QG4SQBYJGQBMRW663KSUETJ2X7ZAI7HOJZWOV4GB2DG4RYOI2GH3T",
  verifier: "CCKP6V2F4JAGQKWI6MR6VMD5Q724ZQR54XIF4PVDRQAYMQQ2F34TB2EF",
  auditor: "CA6MTNOC3NGLNYILFKTXLCRJACBENEMO2FF6BYRALJOYIVKV45IWWJYK",
};
const AUDITOR_ID = 0;
const T = 10_000_000n; // 7 decimals
const DEPOSIT = 100n * T;
const SEND = 40n * T;
const fmt = (x: bigint) => (Number(x) / 1e7).toFixed(2);
const assert = (cond: boolean, msg: string) => { if (!cond) throw new Error(msg); };

async function main() {
  banner("Stellar testnet", RPC_URL, "Confidential tUSDC for lender payouts. Developer preview: privacy is not guaranteed yet.");
  const acc = loadAccounts();
  await Promise.all([acc.issuer, acc.admin, acc.lenderSenior, acc.lenderJunior].map((k) => ensureFunded(k)));
  const asset = tusdcAsset(acc.issuer);
  const tusdc = await ensureSac(acc.admin, asset);

  step("01", "Give two lenders some tUSDC");
  const bal = async (k: Keypair) => view<bigint>(acc.admin, tusdc, "balance", [sv.addr(k.publicKey())]).catch(() => -1n);
  for (const k of [acc.lenderSenior, acc.lenderJunior]) {
    if ((await bal(k)) < 0n) await classic(k, Operation.changeTrust({ asset }), "trustline tUSDC");
  }
  if ((await bal(acc.lenderSenior)) < DEPOSIT) {
    await classic(acc.issuer, Operation.payment({ destination: acc.lenderSenior.publicKey(), asset, amount: "100" }), "issue 100 tUSDC to the Senior lender");
  }
  kv("sender", acc.lenderSenior.publicKey().slice(0, 10) + "…");
  kv("recipient", acc.lenderJunior.publicKey().slice(0, 10) + "…");

  step("02", "Wrap tUSDC in a confidential token (OpenZeppelin factory)");
  const client = new ChainClient({ rpcUrl: RPC_URL, networkPassphrase: PASSPHRASE, contracts: { token: OZ.factory, verifier: OZ.verifier, auditor: OZ.auditor } });
  const deployer = keypairSigner(acc.admin.secret(), PASSPHRASE);
  const { Address: Addr14, xdr: xdr14 } = sdk14;
  const args = [
    new Addr14(tusdc).toScVal(), new Addr14(OZ.verifier).toScVal(), new Addr14(OZ.auditor).toScVal(),
    xdr14.ScVal.scvU32(Math.floor(Math.random() * 2 ** 32)),
  ];
  const fromLedger = (await server.getLatestLedger()).sequence;
  const dep = await client.invoke(OZ.factory, "deploy_vanilla_token", args as never, deployer);
  const ctoken = Addr14.fromScVal(dep.returnValue as never).toString();
  txLog.push({ label: "deploy confidential tUSDC", hash: dep.hash });
  kv("confidential tUSDC", `${ctoken.slice(0, 8)}…${ctoken.slice(-6)}`);
  note(explorerContract(ctoken));

  const tokenClient = new ChainClient({ rpcUrl: RPC_URL, networkPassphrase: PASSPHRASE, contracts: { token: ctoken, verifier: OZ.verifier, auditor: OZ.auditor } });
  const addrF = addressToField(ctoken);
  const kAud: Point = await tokenClient.auditorKey(AUDITOR_ID);
  const reg = new CircuitProver(loadCircuit("register"));
  const wd = new CircuitProver(loadCircuit("withdraw"));
  const tr = new CircuitProver(loadCircuit("transfer"));
  try {
    const A = { kp: acc.lenderSenior, signer: keypairSigner(acc.lenderSenior.secret(), PASSPHRASE), keys: deriveKeys(randomScalar(), addrF) as KeyPair };
    const B = { kp: acc.lenderJunior, signer: keypairSigner(acc.lenderJunior.secret(), PASSPHRASE), keys: deriveKeys(randomScalar(), addrF) as KeyPair };
    const engine = (p: typeof A) => new StateEngine({ client: tokenClient, store: new MemoryStore(), keys: p.keys, address: p.kp.publicKey(), fromLedger });
    const eA = engine(A), eB = engine(B);

    step("03", "Register both lenders (proof verified on-chain)");
    for (const [n, p] of [["Senior lender", A], ["Junior lender", B]] as const) {
      const w = buildRegisterWitness(p.keys, p.kp.publicKey());
      const { proof } = await reg.prove(w.inputs);
      const r = await submitRegister(tokenClient, p.signer, p.kp.publicKey(), AUDITOR_ID, w, proof);
      txLog.push({ label: `register ${n}`, hash: r.hash });
      ok(`${n} registered`);
    }

    step("04", `Senior lender deposits ${fmt(DEPOSIT)} tUSDC`);
    const d = await submitDeposit(tokenClient, A.signer, A.kp.publicKey(), A.kp.publicKey(), DEPOSIT);
    const m = await submitMerge(tokenClient, A.signer, A.kp.publicKey());
    txLog.push({ label: "deposit", hash: d.hash }, { label: "merge", hash: m.hash });
    const sA = await eA.sync();
    assert(sA.spendable.v === DEPOSIT, "sender balance mismatch");
    ok("deposit is public, the balance afterwards is a commitment");

    step("05", `Private transfer of ${fmt(SEND)} tUSDC to the Junior lender`);
    const { v, r: blinding } = await eA.spendableForProof();
    const w = buildTransferWitness({ keys: A.keys, v, r: blinding, amount: SEND, pvkB: B.keys.PVK, kAudR: kAud, kAudS: kAud });
    const { proof } = await tr.prove(w.inputs);
    const t = await submitTransfer(tokenClient, A.signer, A.kp.publicKey(), B.kp.publicKey(), w, proof);
    txLog.push({ label: "confidential transfer", hash: t.hash });
    const [a2, b2] = [await eA.sync(), await eB.sync()];
    assert(a2.spendable.v === DEPOSIT - SEND && b2.receiving.v === SEND, "balances after transfer do not match");
    ok(`proof verified on-chain; the recipient decrypts ${fmt(b2.receiving.v)} from the event`);
    note("Caveat: this verifier accepts non-zero-knowledge proofs for now, so the amount may leak from the proof.");

    step("06", "Junior lender withdraws back to public tUSDC");
    const mb = await submitMerge(tokenClient, B.signer, B.kp.publicKey());
    txLog.push({ label: "merge", hash: mb.hash });
    await eB.sync();
    const sb = await eB.spendableForProof();
    const ww = buildWithdrawWitness({ keys: B.keys, v: sb.v, r: sb.r, amount: SEND, kAudS: kAud });
    const wp = await wd.prove(ww.inputs);
    const wr = await submitWithdraw(tokenClient, B.signer, B.kp.publicKey(), B.kp.publicKey(), SEND, ww, wp.proof);
    txLog.push({ label: "withdraw", hash: wr.hash });
    ok(`Junior lender tUSDC balance: ${fmt(await bal(B.kp))}`);
  } finally {
    await Promise.all([reg.destroy(), wd.destroy(), tr.destroy()]);
  }

  console.log(`\n${c.soft("Transactions")}`);
  for (const x of txLog) console.log(`  ${x.label.padEnd(28)} ${explorerTx(x.hash)}`);
}

main().catch((e) => { console.error("\nCONFIDENTIAL FAILED", e); process.exit(1); });
