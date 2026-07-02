"use client";

import { useEffect, useState } from "react";
import type { Market, Settlement } from "@/lib/types";
import { api } from "@/lib/api";
import { countdown, inr, num } from "@/lib/format";

export default function MarketHeader({ market }: { market: Market }) {
  const [, tick] = useState(0);
  const [settlement, setSettlement] = useState<Settlement | null>(null);

  useEffect(() => {
    const id = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // Resolved markets have a settlement record (YES/NO outcome + payout).
  useEffect(() => {
    setSettlement(null);
    if (market.status !== "resolved") return;
    let alive = true;
    api
      .settlementForMarket(market.id)
      .then((s) => alive && setSettlement(s))
      .catch(() => {
        /* 404 until the market is actually settled — leave null */
      });
    return () => {
      alive = false;
    };
  }, [market.id, market.status]);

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

      {/* Settled outcome banner (resolved markets) */}
      {settlement ? (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-3 ${
            settlement.resolution
              ? "border-emerald/40 bg-emerald/10"
              : "border-rose/40 bg-rose/10"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-on-surface">
              verified
            </span>
            <span className="data-md text-on-surface">
              Settled —{" "}
              <span className={settlement.resolution ? "text-emerald" : "text-rose"}>
                {settlement.resolution ? "YES" : "NO"} won
              </span>
            </span>
          </div>
          <span className="label-xs-n text-on-surface-variant">
            Payout {inr(settlement.totalPayout)} · {settlement.totalPositions}{" "}
            positions
          </span>
        </div>
      ) : (
        /* YES / NO probability bar */
        <div className="relative h-16 w-full overflow-hidden rounded-lg border border-outline-variant/30 bg-surface-lowest">
          <div className="absolute inset-y-0 left-0 bg-emerald/30" style={{ width: `${yesPct}%` }} />
          <div className="absolute inset-y-0 right-0 bg-rose/30" style={{ width: `${noPct}%` }} />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-4">
            <span className="data-md text-white drop-shadow">YES {yesPct}%</span>
            <span className="data-md text-white drop-shadow">NO {noPct}%</span>
          </div>
        </div>
      )}
    </div>
  );
}
