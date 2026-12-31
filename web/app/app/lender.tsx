"use client";
import { useCallback, useEffect, useState } from "react";
import { getAddress, getNetwork, isConnected, requestAccess } from "@stellar/freighter-api";
import * as chain from "@/lib/chain";

const explorer = (h: string) => `https://stellar.expert/explorer/testnet/tx/${h}`;
type Msg = { kind: "ok" | "err"; text: string; hash?: string } | null;

export function Lender() {
  const [who, setWho] = useState<string | null>(null);
  const [net, setNet] = useState<string>("");
  const [pool, setPool] = useState<chain.PoolView | null>(null);
  const [bal, setBal] = useState<bigint | null>(null);
  const [trust, setTrust] = useState<boolean | null>(null);
  const [exists, setExists] = useState<boolean | null>(null);
  const [shares, setShares] = useState<[bigint, bigint]>([0n, 0n]);
  const [tranche, setTranche] = useState(chain.SENIOR);
  const [amount, setAmount] = useState("1000");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const refresh = useCallback(async (a: string | null) => {
    chain.poolView().then(setPool).catch(() => setPool(null));
    if (!a) return;
    const ex = await chain.accountExists(a);
    setExists(ex);
    if (!ex) return;
    const t = await chain.hasTrustline(a);
    setTrust(t);
    if (t) setBal(await chain.myBalance(a));
    setShares([await chain.myShares(a, chain.SENIOR), await chain.myShares(a, chain.JUNIOR)]);
  }, []);

  useEffect(() => { refresh(null); }, [refresh]);

  async function connect() {
    setMsg(null);
    try {
      const c = await isConnected();
      if (!c.isConnected) throw new Error("Freighter is not installed or not available in this browser.");
      const acc = await requestAccess();
      if (acc.error) throw new Error("Connection refused in Freighter.");
      const n = await getNetwork();
      setNet(n.network ?? "");
      const a = (await getAddress()).address;
      setWho(a);
      await refresh(a);
    } catch (e) { setMsg({ kind: "err", text: (e as Error).message }); }
  }

  async function act(label: string, fn: () => Promise<string>) {
    setBusy(true); setMsg(null);
    try {
      const hash = await fn();
      setMsg({ kind: "ok", text: label, hash });
      await refresh(who);
    } catch (e) { setMsg({ kind: "err", text: friendly((e as Error).message) }); }
    setBusy(false);
  }

  const wrongNet = who && net && !/test/i.test(net);
  const t = tranche === chain.SENIOR ? pool?.senior : pool?.junior;
  const mine = shares[tranche];

  return (
    <div className="appgrid">
      <div className="tranche">
        <h3 className="ticker">Pool</h3>
        <dl>
          <div><dt>Senior NAV</dt><dd>{pool ? chain.fromUnits(pool.senior.nav) : "…"}</dd></div>
          <div><dt>Senior share price</dt><dd>{pool ? (Number(pool.senior.price) / 1e7).toFixed(4) : "…"}</dd></div>
          <div><dt>Junior NAV</dt><dd>{pool ? chain.fromUnits(pool.junior.nav) : "…"}</dd></div>
          <div><dt>Junior share price</dt><dd>{pool ? (Number(pool.junior.price) / 1e7).toFixed(4) : "…"}</dd></div>
          <div><dt>Cash</dt><dd>{pool ? chain.fromUnits(pool.cash) : "…"}</dd></div>
          <div><dt>Lent out</dt><dd>{pool ? chain.fromUnits(pool.outstanding) : "…"}</dd></div>
        </dl>
        <p className="note">Read live from the pool contract on Stellar testnet. Amounts in tUSDC, a test asset.</p>
      </div>

      <div className="tranche">
        <h3 className="ticker">Your wallet</h3>
        {!who ? (
          <>
            <p>Connect Freighter, set to Testnet.</p>
            <button className="appbtn" onClick={connect}>Connect wallet</button>
          </>
        ) : (
          <>
            <dl>
              <div><dt>Account</dt><dd className="mono">{who.slice(0, 6)}…{who.slice(-6)}</dd></div>
              <div><dt>tUSDC</dt><dd>{bal === null ? "–" : chain.fromUnits(bal)}</dd></div>
              <div><dt>Senior shares</dt><dd>{chain.fromUnits(shares[0])}</dd></div>
              <div><dt>Junior shares</dt><dd>{chain.fromUnits(shares[1])}</dd></div>
            </dl>
            {wrongNet && <p className="warn">Freighter is on {net}. Switch it to Testnet.</p>}
            {exists === false && <p className="warn">This account does not exist on testnet yet. Fund it with the Stellar Friendbot, or ask the presenter.</p>}
            {exists && trust === false && (
              <button className="appbtn" disabled={busy} onClick={() => act("tUSDC trustline added", () => chain.addTrustline(who))}>Add the tUSDC trustline</button>
            )}
            {exists && trust && (
              <>
                <div className="field">
                  <label>Tranche
                    <select value={tranche} onChange={(e) => setTranche(Number(e.target.value))}>
                      <option value={chain.SENIOR}>Senior: paid first</option>
                      <option value={chain.JUNIOR}>Junior: first loss, higher yield</option>
                    </select>
                  </label>
                  <label>Amount (tUSDC)
                    <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </label>
                </div>
                <div className="actions">
                  <button className="appbtn" disabled={busy || !Number(amount)} onClick={() => act(`Deposited ${amount} tUSDC`, () => chain.deposit(who, tranche, chain.toUnits(amount)))}>Deposit</button>
                  <button className="appbtn ghost" disabled={busy || mine === 0n} onClick={() => act("Withdrew all shares of this tranche", () => chain.withdraw(who, tranche, mine))}>Withdraw all {tranche === chain.SENIOR ? "Senior" : "Junior"}</button>
                </div>
                {t && <p className="note">1 share is worth {(Number(t.price) / 1e7).toFixed(4)} tUSDC right now.</p>}
              </>
            )}
          </>
        )}
        {busy && <p className="note">Waiting for the signature and the network…</p>}
        {msg && (
          <p className={msg.kind === "ok" ? "okmsg" : "warn"}>
            {msg.text}{msg.hash && <> · <a href={explorer(msg.hash)} target="_blank" rel="noreferrer">View transaction</a></>}
          </p>
        )}
      </div>
    </div>
  );
}

function friendly(m: string) {
  if (/InsufficientLiquidity|#207/.test(m)) return "The pool does not have enough cash for this withdrawal: it is lent out.";
  if (/refused|rejected|declined/i.test(m)) return "Signature refused in Freighter.";
  return m.length > 180 ? m.slice(0, 180) + "…" : m;
}
