"use client";
import { useEffect, useState } from "react";
import type { Step } from "@/data/demo";

export function Replay({ steps }: { steps: Step[] }) {
  const [shown, setShown] = useState(steps.length);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (shown >= steps.length) { setPlaying(false); return; }
    const t = setTimeout(() => setShown((s) => s + 1), 1400);
    return () => clearTimeout(t);
  }, [playing, shown, steps.length]);

  const start = () => { setShown(1); setPlaying(true); };

  return (
    <div>
      <div className="replay-bar">
        <button onClick={start} disabled={playing}>{playing ? "Playing…" : "Replay the run"}</button>
        <span className="note">{shown} of {steps.length} steps</span>
      </div>
      <ol className="replay">
        {steps.slice(0, shown).map((s) => (
          <li key={s.n} className="replay-step">
            <div className="replay-head"><span className="k">{s.n}</span><h3>{s.title}</h3></div>
            <p>{s.text}</p>
            <ul className="txlist">
              {s.txs.map((t) => (
                <li key={t.url}><span>{t.label}</span><a href={t.url} target="_blank" rel="noreferrer">View transaction</a></li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
