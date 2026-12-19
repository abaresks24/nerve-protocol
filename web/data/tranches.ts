// Tranche display names and live metrics.
// Names are labels only: the pool tracks shares internally, no token with these tickers is issued.
// Metrics are null until real data is added. The site shows "—" for null. Never put a placeholder number here.
export type Metric = string | null;

export interface TrancheView {
  ticker: string;
  role: "Senior" | "Junior";
  line: string;
  yield: Metric; // net yield, e.g. "7.40%"
  metrics: { label: string; value: Metric }[];
  terms: { label: string; value: string }[]; // protocol parameters, true by construction
}

export const tranches: TrancheView[] = [
  {
    ticker: "nUSD",
    role: "Senior",
    line: "Paid first. Loses last.",
    yield: null,
    metrics: [
      { label: "Deposits", value: null },
      { label: "Share price", value: null },
      { label: "Utilisation", value: null },
    ],
    terms: [
      { label: "Funds", value: "70% of each advance" },
      { label: "Owed", value: "Funded part plus 5% coupon" },
      { label: "Loses", value: "After Junior is gone" },
    ],
  },
  {
    ticker: "snUSD",
    role: "Junior",
    line: "Paid second. Loses first.",
    yield: null,
    metrics: [
      { label: "Deposits", value: null },
      { label: "Share price", value: null },
      { label: "Utilisation", value: null },
    ],
    terms: [
      { label: "Funds", value: "30% of each advance" },
      { label: "Owed", value: "The rest of the cap" },
      { label: "Loses", value: "First" },
    ],
  },
];
