import run from "./deployment.json";
import { EXPLORER } from "./run";

export type Tx = { label: string; url: string };
export type Step = { n: string; title: string; text: string; txs: Tx[] };

const all: Tx[] = run.transactions.map((t) => ({ label: t.label, url: `${EXPLORER}/tx/${t.hash}` }));
const pick = (test: (l: string) => boolean) => all.filter((t) => test(t.label));
const money = (raw: string) => (Number(BigInt(raw) / 10_000_000n)).toLocaleString("en-US", { minimumFractionDigits: 2 });
const r = run.result;

export const steps: Step[] = [
  {
    n: "01", title: "Deploy the contracts",
    text: "Five contracts go on Stellar testnet: revenue verifier, pool, facility, document registry and the borrower's mailbox. Two test accounts receive tUSDC.",
    txs: pick((l) => /^(issue|upload|deploy|pool\.set|verifier\.set)/.test(l)),
  },
  {
    n: "02", title: "Lenders fund the pool",
    text: `Senior deposits ${money(r.seniorDeposited)} and Junior deposits ${money(r.juniorDeposited)}. The pool is split into the two tranches.`,
    txs: pick((l) => /deposit/.test(l)),
  },
  {
    n: "03", title: "Documents are registered",
    text: "The agreement and a revenue report are registered by hash. The auditor validates the agreement. A figure is published only with the borrower's signature.",
    txs: pick((l) => l.startsWith("registry")),
  },
  {
    n: "04", title: "Two facilities open",
    text: "Startup A is a healthy SaaS and receives its advance through its mailbox. Startup B is built to default, so the loss path can be seen.",
    txs: pick((l) => /^(open facility|mailbox\.bind|mailbox pays)/.test(l)),
  },
  {
    n: "05", title: "Repayments, each proven",
    text: "Every month the borrower proves in zero knowledge that the amount repaid follows from its attested revenue and its private rate. The Soroban contract verifies the proof before money moves. For Startup A the mailbox repays the pool first and pays the rest to the anchor account.",
    txs: pick((l) => /^(repay|mailbox receives)/.test(l)),
  },
  {
    n: "06", title: "A default",
    text: `Startup B stops paying. After the grace period the default is declared. The loss of ${money(r.loss[0])} is absorbed by Junior first: Senior is not touched.`,
    txs: pick((l) => l.startsWith("declare default")),
  },
  {
    n: "07", title: "Lenders withdraw",
    text: `Senior redeems ${money(r.seniorRedeemed)} for ${money(r.seniorDeposited)} deposited. Junior redeems ${money(r.juniorRedeemed)} for ${money(r.juniorDeposited)} deposited.`,
    txs: pick((l) => /withdraws all/.test(l)),
  },
];

export const recordedOn = run.generatedAt.slice(0, 10);
