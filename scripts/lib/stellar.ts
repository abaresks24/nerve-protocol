import {
  authorizeEntry,
  Address, BASE_FEE, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr, Asset,
} from "@stellar/stellar-sdk";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./paths.js";

export const RPC_URL = process.env.STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org";
export const PASSPHRASE = process.env.STELLAR_NETWORK_PASSPHRASE ?? Networks.TESTNET;
export const FRIENDBOT = process.env.FRIENDBOT_URL ?? "https://friendbot.stellar.org";
export const server = new rpc.Server(RPC_URL);

export const explorerTx = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const explorerContract = (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`;
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- scval helpers -------------------------------------------------------
export const sv = {
  addr: (a: string) => new Address(a).toScVal(),
  i128: (n: bigint) => nativeToScVal(n, { type: "i128" }),
  u64: (n: bigint | number) => nativeToScVal(BigInt(n), { type: "u64" }),
  u32: (n: number) => nativeToScVal(n, { type: "u32" }),
  bytes: (b: Buffer | Uint8Array) => xdr.ScVal.scvBytes(Buffer.from(b)),
  bool: (b: boolean) => nativeToScVal(b, { type: "bool" }),
  sym: (x: string) => nativeToScVal(x, { type: "symbol" }),
};

// ---- keys ----------------------------------------------------------------
const KEYS_FILE = join(ROOT, "keys", "accounts.json");
export const ACCOUNT_NAMES = ["issuer", "admin", "lenderSenior", "lenderJunior", "startupA", "startupB", "auditor", "anchor"] as const;
export type AccountName = (typeof ACCOUNT_NAMES)[number];

/** Test keys are generated locally on first run and never committed (keys/ is git-ignored). */
export function loadAccounts(): Record<AccountName, Keypair> {
  mkdirSync(join(ROOT, "keys"), { recursive: true });
  let secrets: Record<string, string> = existsSync(KEYS_FILE) ? JSON.parse(readFileSync(KEYS_FILE, "utf8")) : {};
  let changed = false;
  for (const n of ACCOUNT_NAMES) if (!secrets[n]) { secrets[n] = Keypair.random().secret(); changed = true; }
  if (changed) writeFileSync(KEYS_FILE, JSON.stringify(secrets, null, 2), { mode: 0o600 });
  return Object.fromEntries(ACCOUNT_NAMES.map((n) => [n, Keypair.fromSecret(secrets[n]!)])) as Record<AccountName, Keypair>;
}

export async function ensureFunded(kp: Keypair): Promise<boolean> {
  try { await server.getAccount(kp.publicKey()); return false; } catch { /* not found */ }
  const r = await fetch(`${FRIENDBOT}?addr=${encodeURIComponent(kp.publicKey())}`);
  if (!r.ok) throw new Error(`friendbot failed for ${kp.publicKey()}: ${r.status} ${await r.text()}`);
  for (let i = 0; i < 20; i++) { try { await server.getAccount(kp.publicKey()); return true; } catch { await sleep(1000); } }
  throw new Error("account not visible after friendbot");
}

// ---- errors --------------------------------------------------------------
export class ContractFailure extends Error {
  constructor(message: string, public code?: number) { super(message); }
}
function parseErr(text: string): ContractFailure {
  const m = text.match(/Error\(Contract, #(\d+)\)/);
  return new ContractFailure(text, m ? Number(m[1]) : undefined);
}

export interface TxResult { hash: string; returnValue?: xdr.ScVal; cpuInsns?: number; memBytes?: number }
export const txLog: { label: string; hash: string }[] = [];

async function build(source: Keypair, ops: xdr.Operation[], fee = "100000") {
  const account = await server.getAccount(source.publicKey());
  let b = new TransactionBuilder(account, { fee, networkPassphrase: PASSPHRASE }).setTimeout(120);
  for (const o of ops) b = b.addOperation(o);
  return b.build();
}

/** Simulate only (no submission). Returns the decoded value or throws ContractFailure. */
export async function simulate(source: Keypair, op: xdr.Operation) {
  const sim = await server.simulateTransaction(await build(source, [op]));
  if (rpc.Api.isSimulationError(sim)) throw parseErr(sim.error);
  return sim;
}

export async function view<T = unknown>(source: Keypair, contractId: string, fn: string, args: xdr.ScVal[] = []): Promise<T> {
  const { Contract } = await import("@stellar/stellar-sdk");
  const sim = await simulate(source, new Contract(contractId).call(fn, ...args));
  return scValToNative((sim as rpc.Api.SimulateTransactionSuccessResponse).result!.retval) as T;
}

/** Simulate, assemble, sign, submit and wait. Throws ContractFailure on a contract error. */
export async function send(source: Keypair, op: xdr.Operation, label: string, cosign: Keypair[] = []): Promise<TxResult> {
  const tx = await build(source, [op]);
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw parseErr(sim.error);
  const ok = sim as rpc.Api.SimulateTransactionSuccessResponse;
  const simRes = ok.transactionData.build().resources;
  // Other signers (for example a borrower's consent) sign their own authorisation entries.
  if (cosign.length && ok.result) {
    const until = (await server.getLatestLedger()).sequence + 200;
    ok.result.auth = await Promise.all(ok.result.auth.map(async (e) => {
      const cr = e.credentials;
      if (cr.type !== "sorobanCredentialsAddress" && cr.type !== "sorobanCredentialsAddressV2") return e;
      const addr = cr.type === "sorobanCredentialsAddress" ? cr.address : cr.addressV2;
      const who = Address.fromScAddress(addr.address).toString();
      const kp = cosign.find((k) => k.publicKey() === who);
      return kp ? authorizeEntry(e, kp, until, PASSPHRASE) : e;
    }));
  }
  const prepared = rpc.assembleTransaction(tx, sim).build();
  prepared.sign(source);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new ContractFailure(`send error: ${JSON.stringify(sent.errorResult?.toXDR("base64"))}`);
  // A dropped connection while polling must not lose a transaction that is already submitted.
  const poll = async () => {
    for (let k = 0; ; k++) {
      try { return await server.getTransaction(sent.hash); }
      catch (e) { if (k >= 8) throw e; await sleep(1500); }
    }
  };
  let res = await poll();
  for (let i = 0; i < 60 && res.status === rpc.Api.GetTransactionStatus.NOT_FOUND; i++) {
    await sleep(1000);
    res = await poll();
  }
  if (res.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    // Re-simulate the signed transaction: with auth entries present the node enforces them and says why it fails.
    const again = await server.simulateTransaction(prepared).catch(() => undefined);
    const reason = again && rpc.Api.isSimulationError(again) ? `: ${again.error.slice(0, 300)}` : "";
    throw new ContractFailure(`tx ${sent.hash} ${res.status}${reason}`);
  }
  txLog.push({ label, hash: sent.hash });
  return {
    hash: sent.hash,
    returnValue: res.returnValue,
    cpuInsns: simRes.instructions,
    memBytes: simRes.diskReadBytes,
  };
}

export const invoke = async (contractId: string, fn: string, args: xdr.ScVal[]) => {
  const { Contract } = await import("@stellar/stellar-sdk");
  return new Contract(contractId).call(fn, ...args);
};

// ---- deploy --------------------------------------------------------------
export async function deployContract(
  source: Keypair, wasm: Buffer, ctorArgs: xdr.ScVal[], label: string,
): Promise<{ id: string; wasmHash: string; hashes: string[] }> {
  const up = await send(source, Operation.uploadContractWasm({ wasm }), `upload ${label} wasm`);
  const wasmHash = Buffer.from(scValToNative(up.returnValue!) as Uint8Array);
  const created = await send(
    source,
    Operation.createCustomContract({ address: new Address(source.publicKey()), wasmHash, constructorArgs: ctorArgs }),
    `deploy ${label}`,
  );
  return { id: Address.fromScVal(created.returnValue!).toString(), wasmHash: wasmHash.toString("hex"), hashes: [up.hash, created.hash] };
}

// ---- tUSDC (test asset, NOT issued by Circle) ----------------------------
export function tusdcAsset(issuer: Keypair) { return new Asset("tUSDC", issuer.publicKey()); }

export async function ensureSac(source: Keypair, asset: Asset): Promise<string> {
  const id = asset.contractId(PASSPHRASE);
  try { await send(source, Operation.createStellarAssetContract({ asset }), `wrap ${asset.getCode()} as Stellar Asset Contract`); }
  catch (e) { if (!/already exists|ExistingValue|Storage/.test(String(e))) throw e; }
  return id;
}

export async function classic(source: Keypair, op: xdr.Operation, label: string): Promise<string> {
  const tx = await build(source, [op], "10000");
  tx.sign(source);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error(`classic tx error ${label}`);
  let res = await server.getTransaction(sent.hash);
  for (let i = 0; i < 60 && res.status === rpc.Api.GetTransactionStatus.NOT_FOUND; i++) { await sleep(1000); res = await server.getTransaction(sent.hash); }
  if (res.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`classic tx ${label} ${res.status}`);
  txLog.push({ label, hash: sent.hash });
  return sent.hash;
}

export { BASE_FEE, Operation, Asset };
