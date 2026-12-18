import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { CIRCUITS, ROOT, tools } from "./paths.js";
import { attest, type OracleKey } from "./oracle.js";

const byteArr = (hex: string) => "[" + [...Buffer.from(hex, "hex")].map((b) => `"${b}"`).join(", ") + "]";
const run = (cmd: string, args: string[], cwd: string) =>
  execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

export interface Commitments {
  oracleKeyHash: bigint;
  rateCommitment: bigint;
}

/** Poseidon2 commitments computed by the same Noir library the circuit uses. */
export function computeCommitments(rateBps: bigint, salt: bigint, key: OracleKey): Commitments {
  const { nargo } = tools();
  const dir = join(CIRCUITS, "hashes");
  const name = `tmp_${process.pid}_${Date.now()}`;
  const file = join(dir, `${name}.toml`);
  writeFileSync(
    file,
    `rate_bps = "${rateBps}"\nsalt = "${salt}"\nx = ${byteArr(key.x)}\ny = ${byteArr(key.y)}\n`,
  );
  try {
    const out = run(nargo, ["execute", "--prover-name", name, "w_" + name], dir);
    const m = out.match(/Circuit output: \(?(0x[0-9a-f]+),\s*(0x[0-9a-f]+)\)?/i);
    if (!m) throw new Error("cannot parse nargo output: " + out);
    return { oracleKeyHash: BigInt(m[1]!), rateCommitment: BigInt(m[2]!) };
  } finally {
    rmSync(file, { force: true });
    rmSync(join(dir, "target", `w_${name}.gz`), { force: true });
  }
}

export interface ProofInput {
  startupId: bigint;
  period: bigint;
  revenue: bigint;
  rateBps: bigint;
  rateSalt: bigint;
  minRevenue: bigint;
  amountDue: bigint;
  oracle: OracleKey;
  oracleKeyHash: bigint;
  rateCommitment: bigint;
  /** override for negative tests (forged proofs) */
  signatureHex?: string;
}

export interface ProofArtifacts {
  proof: Buffer;
  publicInputs: Buffer;
  vk: Buffer;
}

const rev = join(CIRCUITS, "revenue");

export function proverToml(i: ProofInput): string {
  const sig = i.signatureHex ?? attest(i.oracle, i.startupId, i.period, i.revenue);
  return [
    `startup_id = "${i.startupId}"`,
    `period = "${i.period}"`,
    `oracle_key_hash_pub = "0x${i.oracleKeyHash.toString(16)}"`,
    `rate_commitment_pub = "0x${i.rateCommitment.toString(16)}"`,
    `min_revenue = "${i.minRevenue}"`,
    `amount_due = "${i.amountDue}"`,
    `revenue = "${i.revenue}"`,
    `rate_bps = "${i.rateBps}"`,
    `rate_salt = "0x${i.rateSalt.toString(16)}"`,
    `oracle_x = ${byteArr(i.oracle.x)}`,
    `oracle_y = ${byteArr(i.oracle.y)}`,
    `signature = ${byteArr(sig)}`,
    "",
  ].join("\n");
}

/** Compile the circuit and write the ZK verification key (flavour: bb `-t evm`). */
export function buildVk(): Buffer {
  const { nargo, bb } = tools();
  run(nargo, ["compile"], rev);
  const out = join(rev, "target", "zk");
  mkdirSync(out, { recursive: true });
  run(bb, ["write_vk", "-t", "evm", "-b", join(rev, "target", "revenue.json"), "-o", out], rev);
  return readFileSync(join(out, "vk"));
}

/** Execute the circuit on the given inputs and produce a ZK proof (UltraHonk, Keccak transcript). */
export function prove(i: ProofInput, tag: string): ProofArtifacts {
  const { nargo, bb } = tools();
  const pname = `p_${tag}`;
  const tomlPath = join(rev, `${pname}.toml`);
  writeFileSync(tomlPath, proverToml(i));
  const out = join(rev, "target", "proofs", tag);
  mkdirSync(out, { recursive: true });
  try {
    run(nargo, ["execute", "--prover-name", pname, `w_${tag}`], rev);
    const vkDir = join(rev, "target", "zk");
    if (!existsSync(join(vkDir, "vk"))) buildVk();
    run(
      bb,
      ["prove", "-t", "evm", "-b", join(rev, "target", "revenue.json"), "-w", join(rev, "target", `w_${tag}.gz`),
        "-k", join(vkDir, "vk"), "-o", out],
      rev,
    );
    run(bb, ["verify", "-t", "evm", "-k", join(vkDir, "vk"), "-p", join(out, "proof"), "-i", join(out, "public_inputs")], rev);
    return {
      proof: readFileSync(join(out, "proof")),
      publicInputs: readFileSync(join(out, "public_inputs")),
      vk: readFileSync(join(vkDir, "vk")),
    };
  } finally {
    rmSync(tomlPath, { force: true });
  }
}

export { ROOT, copyFileSync };
