import Link from "next/link";
import type { ReactNode } from "react";
import { REPO } from "@/data/run";
import { tranches } from "@/data/tranches";

export function Symbol({ className }: { className?: string }) {
  const nodes = [[0,-124],[0,124],[-32,-62],[-32,62],[-106,-62],[-106,62],[0,0],[71,0],[108,62],[108,-62]];
  const links = ["M0 -124C-2 -102 -32 -87 -32 -62","M-32 -62C-32 -39 0 -20 0 0","M0 124C-2 102 -32 87 -32 62","M-32 62C-32 39 0 20 0 0","M-106 -62H-32","M-106 62H-32","M0 0H71","M71 0C73 0 108 56 108 62"];
  return (
    <svg className={className} viewBox="-131 -148 262 296" aria-hidden="true">
      <g fill="#fff">{nodes.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={24} />)}</g>
      <g fill="none" stroke="#fff" strokeWidth={27} strokeLinecap="round">{links.map((d) => <path key={d} d={d} />)}</g>
    </svg>
  );
}

/** The mark melted into the page: large, tone on tone, edges roughened by grain and fading to the right. */
export function MeltedSymbol() {
  const nodes = [[0,-124],[0,124],[-32,-62],[-32,62],[-106,-62],[-106,62],[0,0],[71,0],[108,62],[108,-62]];
  const links = ["M0 -124C-2 -102 -32 -87 -32 -62","M-32 -62C-32 -39 0 -20 0 0","M0 124C-2 102 -32 87 -32 62","M-32 62C-32 39 0 20 0 0","M-106 -62H-32","M-106 62H-32","M0 0H71","M71 0C73 0 108 56 108 62"];
  return (
    <svg className="melted" viewBox="-131 -148 262 296" aria-hidden="true">
      <defs>
        <filter id="melt" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="0" result="b" />
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="9" result="grain" />
          <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.22 0 0 0 0.86" result="ga" />
          <feComposite in="b" in2="ga" operator="in" />
        </filter>
        <linearGradient id="meltfill" gradientUnits="userSpaceOnUse" x1="-110" y1="-120" x2="130" y2="110">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.55" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E3ECFA" />
        </linearGradient>
      </defs>
      <g filter="url(#melt)" opacity="1">
        <g fill="url(#meltfill)">{nodes.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={24} />)}</g>
        <g fill="none" stroke="url(#meltfill)" strokeWidth={27} strokeLinecap="round">{links.map((d) => <path key={d} d={d} />)}</g>
      </g>
    </svg>
  );
}

export function Action({ href, children, external, variant = "link" }: { href: string; children: ReactNode; external?: boolean; variant?: "primary" | "secondary" | "link" }) {
  const cls = `action ${variant}`;
  return external
    ? <a className={cls} href={href} target="_blank" rel="noreferrer">{children}</a>
    : <Link className={cls} href={href}>{children}</Link>;
}

const NAV = [["/lenders", "Earn"], ["/startups", "Borrow"], ["/proof", "Proof"], ["/status", "Status"], ["/contracts", "Contracts"]] as const;

export function Header() {
  return (
    <header className="site-header">
      <div className="wrap">
        <Link className="brand" href="/" aria-label="Nerve Protocol, home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/nerve-horizontal-white.svg" alt="Nerve Protocol" />
        </Link>
        <nav className="nav" aria-label="Main">
          {NAV.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          <a href={REPO} target="_blank" rel="noreferrer">GitHub</a>
        </nav>
        <span className="network"><i />Stellar testnet</span>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="foot-top">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/nerve-horizontal-white.svg" alt="Nerve Protocol" />
          <div className="foot-links">
            {NAV.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
            <a href={REPO} target="_blank" rel="noreferrer">GitHub</a>
          </div>
        </div>
        <p>Nerve Protocol runs on Stellar testnet with test tokens and a mocked revenue oracle. The code is unaudited. Nothing here is an offer or advice. MIT licence.</p>
      </div>
    </footer>
  );
}

export function Section({ label, children, first }: { label: string; children: ReactNode; first?: boolean }) {
  return (
    <section className={`section${first ? " first" : ""}`}>
      <h2>{label}</h2>
      <div className="body">{children}</div>
    </section>
  );
}

export function PageHead({ title, lead }: { label?: string; title: string; lead: string }) {
  return (
    <div className="page-head">
      <h1>{title}</h1>
      <p className="lead">{lead}</p>
    </div>
  );
}

export function Figure({ label, value, unit, loss }: { label: string; value: string; unit?: string; loss?: boolean }) {
  return (
    <div className="figure">
      <div className="label">{label}</div>
      <div className={`n${loss ? " loss" : ""}`}>{value}</div>
      {unit ? <div className="u">{unit}</div> : null}
    </div>
  );
}

/** Two tranche cards: ticker, large yield, rows. Null metrics render as an em dash. */
export function Tranches() {
  return (
    <div className="tranches">
      {tranches.map((t) => (
        <div className="tranche" key={t.ticker}>
          <div className="t-head">
            <h3 className="ticker">{t.ticker}</h3>
            <span className="tag">{t.role}</span>
          </div>
          <p className="t-line">{t.line}</p>
          <div className="t-yield-label">Net yield</div>
          <div className={`yield tn${t.yield ? "" : " empty"}`}>{t.yield ?? "—"}</div>
          <dl>
            {t.metrics.map((m) => (
              <div key={m.label}><dt>{m.label}</dt><dd className={`tn${m.value ? "" : " empty"}`}>{m.value ?? "—"}</dd></div>
            ))}
            {t.terms.map((m) => (
              <div key={m.label}><dt>{m.label}</dt><dd>{m.value}</dd></div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}
