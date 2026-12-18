import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const CIRCUITS = join(ROOT, "circuits");

let cached: { nargo: string; bb: string } | undefined;

/** Resolve the pinned nargo/bb (installs them on first use, sha256-checked). */
export function tools(): { nargo: string; bb: string } {
  if (cached) return cached;
  const out = execFileSync("bash", [join(ROOT, "scripts", "install-toolchain.sh"), "env"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  const get = (k: string) => out.match(new RegExp(`export ${k}=(.+)`))?.[1]?.trim();
  const nargo = get("NARGO");
  const bb = get("BB");
  if (!nargo || !bb) throw new Error("toolchain install failed");
  cached = { nargo, bb };
  return cached;
}
