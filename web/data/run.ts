import run from "./deployment.json";

export const EXPLORER = "https://stellar.expert/explorer/testnet";
export const REPO = "https://github.com/abaresks24/nerve-protocol";
export const contractUrl = (id: string) => `${EXPLORER}/contract/${id}`;

export const ref = {
  date: run.generatedAt.slice(0, 10),
  contracts: {
    revenue_verifier: run.contracts.revenue_verifier.id,
    pool: run.contracts.pool.id,
    facility: run.contracts.facility.id,
    registry: run.contracts.registry.id,
    mailbox: run.contracts.mailbox.id,
    tUSDC: run.token.sac,
  },
  issuer: run.token.issuer,
};
