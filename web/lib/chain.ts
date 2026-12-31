"use client";
import {
  Account, Address, Asset, Contract, Networks, Operation, TransactionBuilder, nativeToScVal, rpc, scValToNative,
} from "@stellar/stellar-sdk";
import { signTransaction } from "@stellar/freighter-api";
import run from "@/data/deployment.json";

export const PASSPHRASE = Networks.TESTNET;
export const RPC_URL = "https://soroban-testnet.stellar.org";
export const POOL = run.contracts.pool.id;
export const TOKEN = run.token.sac;
export const ISSUER = run.token.issuer;
export const asset = new Asset("tUSDC", ISSUER);
const server = new rpc.Server(RPC_URL);

const T = 10_000_000n;
export const toUnits = (s: string) => BigInt(Math.round(Number(s) * 1e7));
export const fromUnits = (x: bigint) => (Number(x) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const SENIOR = 0, JUNIOR = 1;

/** Read-only call, simulated from the issuer account (it always exists on testnet). */
async function read<T>(fn: string, args: ReturnType<typeof nativeToScVal>[], id = POOL): Promise<T> {
  const tx = new TransactionBuilder(new Account(ISSUER, "0"), { fee: "100", networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(id).call(fn, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative((sim as rpc.Api.SimulateTransactionSuccessResponse).result!.retval) as T;
}
const u32 = (n: number) => nativeToScVal(n, { type: "u32" });
const addr = (a: string) => new Address(a).toScVal();

export interface PoolView {
  senior: { nav: bigint; shares: bigint; price: bigint };
  junior: { nav: bigint; shares: bigint; price: bigint };
  cash: bigint; outstanding: bigint;
}
export async function poolView(): Promise<PoolView> {
  const [sT, jT, sP, jP, cash, out] = await Promise.all([
    read<{ nav: bigint; total_shares: bigint }>("tranche", [u32(SENIOR)]),
    read<{ nav: bigint; total_shares: bigint }>("tranche", [u32(JUNIOR)]),
    read<bigint>("share_price", [u32(SENIOR)]), read<bigint>("share_price", [u32(JUNIOR)]),
    read<bigint>("cash", []), read<bigint>("outstanding", []),
  ]);
  return {
    senior: { nav: sT.nav, shares: sT.total_shares, price: sP },
    junior: { nav: jT.nav, shares: jT.total_shares, price: jP },
    cash, outstanding: out,
  };
}
export const myShares = (who: string, tranche: number) => read<bigint>("shares_of", [u32(tranche), addr(who)]);
export const myBalance = (who: string) => read<bigint>("balance", [addr(who)], TOKEN);

export async function hasTrustline(who: string): Promise<boolean> {
  try { await server.getTrustline(who, asset); return true; } catch { return false; }
}
export async function accountExists(who: string): Promise<boolean> {
  try { await server.getAccount(who); return true; } catch { return false; }
}

async function submit(who: string, op: ReturnType<typeof Operation.changeTrust> | ReturnType<Contract["call"]>, soroban: boolean): Promise<string> {
  const account = await server.getAccount(who);
  let tx = new TransactionBuilder(account, { fee: "1000000", networkPassphrase: PASSPHRASE }).addOperation(op).setTimeout(120).build();
  if (soroban) tx = await server.prepareTransaction(tx);
  const signed = await signTransaction(tx.toXDR(), { networkPassphrase: PASSPHRASE, address: who });
  if (signed.error) throw new Error(typeof signed.error === "string" ? signed.error : (signed.error as { message?: string }).message ?? "Signature refused");
  const sent = await server.sendTransaction(TransactionBuilder.fromXDR(signed.signedTxXdr, PASSPHRASE));
  if (sent.status === "ERROR") throw new Error("The network rejected the transaction");
  for (let i = 0; i < 60; i++) {
    const r = await server.getTransaction(sent.hash).catch(() => null);
    if (r && r.status !== rpc.Api.GetTransactionStatus.NOT_FOUND) {
      if (r.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`Transaction failed (${sent.hash})`);
      return sent.hash;
    }
    await new Promise((res) => setTimeout(res, 1000));
  }
  throw new Error(`Timed out waiting for ${sent.hash}`);
}

export const addTrustline = (who: string) => submit(who, Operation.changeTrust({ asset }), false);
export const deposit = (who: string, tranche: number, amount: bigint) =>
  submit(who, new Contract(POOL).call("deposit", addr(who), u32(tranche), nativeToScVal(amount, { type: "i128" })), true);
export const withdraw = (who: string, tranche: number, shares: bigint) =>
  submit(who, new Contract(POOL).call("withdraw", addr(who), u32(tranche), nativeToScVal(shares, { type: "i128" })), true);
void T;
