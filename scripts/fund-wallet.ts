// Prepare a presenter wallet for the site's /app page: `npm run fund -- G...`
// Funds the account with XLM (friendbot), then sends 10,000 tUSDC once the wallet has added the trustline.
import { Operation } from "@stellar/stellar-sdk";
import { Keypair } from "@stellar/stellar-sdk";
import { classic, ensureFunded, loadAccounts, server, tusdcAsset } from "./lib/stellar.js";

const dest = process.argv[2];
if (!dest || !/^G[A-Z2-7]{55}$/.test(dest)) { console.error("Usage: npm run fund -- <Stellar G... address>"); process.exit(1); }

const acc = loadAccounts();
const asset = tusdcAsset(acc.issuer);
const created = await ensureFunded(Keypair.fromPublicKey(dest));
console.log(created ? "Account created and funded with test XLM." : "Account already exists.");
let trust = true;
try { await server.getTrustline(dest, asset); } catch { trust = false; }
if (!trust) {
  console.log("No tUSDC trustline yet. In the site, click \"Add the tUSDC trustline\", then run this command again.");
} else {
  await classic(acc.issuer, Operation.payment({ destination: dest, asset, amount: "10000" }), "send 10,000 tUSDC");
  console.log("Sent 10,000 tUSDC.");
}
