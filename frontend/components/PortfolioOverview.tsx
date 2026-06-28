"use client";

import { inr, inrSigned } from "@/lib/format";

export default function PortfolioOverview({
  netWorth,
  dayPnl,
  allTimePnl,
}: {
  netWorth: number;
  dayPnl: number;
  allTimePnl: number;
}) {
  return (
    <section className="glass-panel col-span-12 mb-8 rounded-xl p-6">
      <h1 className="headline-md mb-6 text-on-surface">Portfolio Overview</h1>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <Stat label="Total Net Worth" value={inr(netWorth)} />
        <Stat label="Day PnL" value={inrSigned(dayPnl)} pnl={dayPnl} divider />
        <Stat
          label="All-time PnL"
          value={inrSigned(allTimePnl)}
          pnl={allTimePnl}
          divider
        />
      </div>
    </section>
  );
}

function Stat({
  label,
  value,
  pnl,
  divider,
}: {
  label: string;
  value: string;
  pnl?: number;
  divider?: boolean;
}) {
  const color =
    pnl === undefined
      ? "text-primary"
      : pnl > 0
        ? "text-primary"
        : pnl < 0
          ? "text-rose"
          : "text-on-surface-variant";
  return (
    <div
      className={`flex flex-col ${
        divider
          ? "border-t border-outline-variant/30 pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0"
          : ""
      }`}
    >
      <span className="label-xs mb-2 tracking-widest text-on-surface-variant">
        {label}
      </span>
      <div className="flex items-center gap-2">
        <span className={`display-lg mono ${color}`}>{value}</span>
        {pnl !== undefined && pnl !== 0 && (
          <span
            className={`material-symbols-outlined rounded-full p-1 text-sm ${color} ${
              pnl > 0 ? "bg-primary/10" : "bg-rose/10"
            }`}
          >
            {pnl > 0 ? "trending_up" : "trending_down"}
          </span>
        )}
      </div>
    </div>
  );
}
