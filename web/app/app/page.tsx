import type { Metadata } from "next";
import { PageHead, Section } from "../components";
import { Lender } from "./lender";

export const metadata: Metadata = { title: "App", description: "Deposit into the Senior or Junior tranche with a Stellar wallet." };

export default function App() {
  return (
    <>
      <PageHead title="Lend from your wallet." lead="Connect Freighter on Stellar testnet. Deposits and withdrawals are signed by you and settle on-chain." />
      <Section label="Pool" first>
        <Lender />
        <p className="note">Testnet only. tUSDC is a test asset with no value. Borrower actions (opening a facility, repaying with a zero-knowledge proof) are run from the repository script, not from this page.</p>
      </Section>
    </>
  );
}
