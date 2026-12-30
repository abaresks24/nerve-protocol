// Terminal output in the Nerve Protocol brand: blue accent, greys, brick red only for defaults and losses.
// Colours come from brand/tokens.json (dark-terminal variants). Plain text when piped or NO_COLOR is set.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./paths.js";

const tokens = JSON.parse(readFileSync(join(ROOT, "brand", "tokens.json"), "utf8")) as { color: Record<string, string> };
const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(";");
const wrap = (hex: string | null, s: string, bold = false) =>
  useColor ? `\x1b[${bold ? "1;" : ""}${hex ? `38;2;${rgb(hex)}` : "39"}m${s}\x1b[0m` : s;

export const c = {
  blue: (s: string) => wrap(tokens.color["blue-light"]!, s),
  blueBold: (s: string) => wrap(tokens.color["blue-light"]!, s, true),
  soft: (s: string) => wrap(tokens.color["mist"]!, s),
  text: (s: string) => wrap(tokens.color["paper"]!, s),
  bold: (s: string) => wrap(tokens.color["paper"]!, s, true),
  alert: (s: string) => wrap(tokens.color["brick-light"]!, s),
};

const WIDTH = 78;
export const say = (s = "") => console.log(s);
export const rule = () => say(c.soft("─".repeat(WIDTH)));
/** Mono label in capitals. */
export const label = (s: string) => c.soft(s.toUpperCase());
export const square = (color: (s: string) => string = c.blue) => color("■");
// eslint-disable-next-line no-control-regex
const vis = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
export const padL = (s: string, n: number) => s.padStart(n);
export const padR = (s: string, n: number) => s.padEnd(n);

/** Three-to-five-line mark, then the wordmark and one line of context. */
export function banner(network: string, rpc: string, assetNote?: string) {
  const mark = ["    o", " o─┐ ╲       o", "    ╲─┬╮", " o─┘ ╱", "    o"];
  const side = [
    "",
    c.bold("NERVE") + " " + c.soft("PROTOCOL"),
    c.soft("Capital is the nerve of war."),
    "",
    "",
  ];
  say();
  mark.forEach((m, i) => say("  " + c.blue(padR(m, 20)) + side[i]));
  say();
  say("  " + label("network") + "  " + c.text(network) + "   " + label("rpc") + "  " + c.text(rpc));
  say("  " + c.soft(assetNote ?? "Revenue oracle is mocked. tUSDC is a test token, not Circle's USDC."));
}

export function step(n: string, title: string) {
  say();
  rule();
  say(c.blueBold(n.padEnd(3)) + " " + c.bold(title));
}

/** Aligned key/value line: label in mono capitals, value after it. */
export const kv = (k: string, v: string) => say("    " + label(padR(k, 16)) + v);
export const note = (s: string) => say("    " + c.soft(s));
export const ok = (s: string) => say("    " + square(c.blue) + " " + s);
export const bad = (s: string) => say("    " + square(c.alert) + " " + c.alert(s));

/** Fixed-width table. widths negative = left aligned, positive = right aligned. */
export function table(widths: number[], cells: string[], head = false) {
  const line = cells
    .map((s, i) => {
      const w = widths[i]!;
      const t = head ? label(s) : s;
      const pad = Math.abs(w) - vis(s).length;
      const sp = " ".repeat(Math.max(pad, 0));
      return w < 0 ? t + sp : sp + t;
    })
    .join("  ");
  say("    " + line);
}
