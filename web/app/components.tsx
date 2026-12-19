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

/** The mark melted into the page: large, tone on tone, edges roughened by grain and fading to the right. */
export function MeltedSymbol() {
  const nodes = [[0,-124],[0,124],[-32,-62],[-32,62],[-106,-62],[-106,62],[0,0],[71,0],[108,62],[108,-62]];
  const links = ["M0 -124C-2 -102 -32 -87 -32 -62","M-32 -62C-32 -39 0 -20 0 0","M0 124C-2 102 -32 87 -32 62","M-32 62C-32 39 0 20 0 0","M-106 -62H-32","M-106 62H-32","M0 0H71","M71 0C73 0 108 56 108 62"];
  return (
    <svg className="melted" viewBox="-190 -190 380 380" aria-hidden="true">
      <defs>
        <filter id="melt" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="2" seed="5" result="warp" />
          <feDisplacementMap in="SourceGraphic" in2="warp" scale="5" result="d" />
          <feGaussianBlur in="d" stdDeviation="1.2" result="b" />
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="9" result="grain" />
          <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.4 0.05" result="ga" />
          <feComposite in="b" in2="ga" operator="in" />
        </filter>
        <linearGradient id="meltfill" gradientUnits="userSpaceOnUse" x1="-130" y1="-150" x2="130" y2="90">
          <stop offset="0" stopColor="#fff" stopOpacity="0.62" />
          <stop offset="0.55" stopColor="#7BA0EA" stopOpacity="0.38" />
          <stop offset="1" stopColor="#7BA0EA" stopOpacity="0.04" />
        </linearGradient>
        <mask id="meltmask"><rect x="-190" y="-190" width="380" height="380" fill="url(#meltfade)" /></mask>
        <linearGradient id="meltfade" x1="0" y1="0" x2="1" y2="0"><stop offset="0.5" stopColor="#fff" /><stop offset="1" stopColor="#000" /></linearGradient>
      </defs>
      <g filter="url(#melt)" mask="url(#meltmask)">
        <g fill="url(#meltfill)">{nodes.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={24} />)}</g>
        <g fill="none" stroke="url(#meltfill)" strokeWidth={27} strokeLinecap="round">{links.map((d) => <path key={d} d={d} />)}</g>
      </g>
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
