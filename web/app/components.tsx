import Link from "next/link";
import type { ReactNode } from "react";
import { REPO } from "@/data/run";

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

export function Action({ href, children, external }: { href: string; children: ReactNode; external?: boolean }) {
  return external
    ? <a className="action" href={href} target="_blank" rel="noreferrer">{children}</a>
    : <Link className="action" href={href}>{children}</Link>;
}

const NAV = [["/lenders", "Lenders"], ["/startups", "Startups"], ["/proof", "Proof"], ["/status", "Status"], ["/contracts", "Contracts"]] as const;

export function Header() {
  return (
    <header className="site-header">
      <div className="wrap">
        <Link className="brand" href="/" aria-label="Nerve Protocol, home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/nerve-horizontal-white.svg" alt="Nerve Protocol" />
        </Link>
        <nav className="nav" aria-label="Main">
          {NAV.map(([href, label]) => <Action key={href} href={href}>{label}</Action>)}
          <Action href={REPO} external>GitHub</Action>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="label">Nerve Protocol</div>
        <div>
          <div className="foot-links">
            {NAV.map(([href, label]) => <Action key={href} href={href}>{label}</Action>)}
            <Action href={REPO} external>GitHub</Action>
            <Action href={`${REPO}/blob/main/brand/BRAND.md`} external>Brand</Action>
          </div>
          <p>Stellar testnet. The revenue oracle is mocked. tEURC is a test token, not Circle&apos;s EURC. Nothing on this site is an offer or advice. The code is unaudited.</p>
          <p>The tagline plays on « l&apos;argent est le nerf de la guerre ». MIT licence.</p>
        </div>
      </div>
    </footer>
  );
}

export function Section({ label, children, first }: { label: string; children: ReactNode; first?: boolean }) {
  return (
    <section className={`section${first ? " first" : ""}`}>
      <div className="rail label">{label}</div>
      <div>{children}</div>
    </section>
  );
}

export function PageHead({ label, title, lead }: { label: string; title: string; lead: string }) {
  return (
    <div className="page-head">
      <div className="label" style={{ marginBottom: 16 }}>{label}</div>
      <h1>{title}</h1>
      <p className="lead soft">{lead}</p>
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
