import run from "./reference-run.json";

const U = 10_000_000;
export const amount = (raw: string | number | bigint) =>
  (Number(raw) / U).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (out: string, inn: string) => {
  const v = ((Number(out) - Number(inn)) / Number(inn)) * 100;
  return `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}%`;
};

export const EXPLORER = "https://stellar.expert/explorer/testnet";
export const REPO = "https://github.com/abaresks24/nerve-protocol";
export const contractUrl = (id: string) => `${EXPLORER}/contract/${id}`;
export const short = (h: string) => `${h.slice(0, 8)}…${h.slice(-4)}`;

export const ref = {
  date: run.generatedAt.slice(0, 10),
  contracts: {
    revenue_verifier: run.contracts.revenue_verifier.id,
    pool: run.contracts.pool.id,
    facility: run.contracts.facility.id,
    tEURC: run.token.sac,
  },
  issuer: run.token.issuer,
  senior: { in: amount(run.result.seniorDeposited), out: amount(run.result.seniorRedeemed), ret: pct(run.result.seniorRedeemed, run.result.seniorDeposited) },
  junior: { in: amount(run.result.juniorDeposited), out: amount(run.result.juniorRedeemed), ret: pct(run.result.juniorRedeemed, run.result.juniorDeposited) },
  loss: amount(Number(run.result.loss[0]) + Number(run.result.loss[1])),
  transactions: run.transactions as { label: string; hash: string; url: string }[],
};
