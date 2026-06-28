"use client";

import { useEffect, useState } from "react";
import type { Market } from "@/lib/types";
import { countdown, num } from "@/lib/format";

export default function MarketHeader({ market }: { market: Market }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // YES probability ≈ lastTradePrice (price in ₹1–99 maps to %). Default 50/50.
  const yesPct =
    market.lastTradePrice != null
      ? Math.min(99, Math.max(1, Math.round(num(market.lastTradePrice))))
      : 50;
  const noPct = 100 - yesPct;

  return (
    <div className="glass-panel flex flex-col gap-4 rounded-xl p-4">
      <div className="flex items-start justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <span className="label-xs rounded border border-outline-variant/30 bg-surface-high px-2 py-0.5 text-on-surface-variant">
              {market.category}
            </span>
            <span className="label-xs flex items-center gap-1 rounded border border-outline-variant/30 bg-surface-high px-2 py-0.5 text-on-surface-variant">
              <span className="material-symbols-outlined text-[14px]">timer</span>
              {countdown(market.expirationDate)}
            </span>
          </div>
          <h1 className="headline-md text-on-surface">{market.title}</h1>
        </div>
        <button className="flex h-8 w-8 items-center justify-center rounded-full border border-outline-variant/30 bg-surface-container transition-colors hover:bg-surface-high">
          <span className="material-symbols-outlined text-[18px] text-on-surface-variant">
            star
          </span>
        </button>
      </div>

      {/* YES / NO probability bar */}
      <div className="relative h-16 w-full overflow-hidden rounded-lg border border-outline-variant/30 bg-surface-lowest">
        <div className="absolute inset-y-0 left-0 bg-emerald/30" style={{ width: `${yesPct}%` }} />
        <div className="absolute inset-y-0 right-0 bg-rose/30" style={{ width: `${noPct}%` }} />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-4">
          <span className="data-md text-white drop-shadow">YES {yesPct}%</span>
          <span className="data-md text-white drop-shadow">NO {noPct}%</span>
        </div>
      </div>
    </div>
  );
}
