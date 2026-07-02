"use client";

import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import type { Trade, TradeEvent } from "@/lib/types";
import { api } from "@/lib/api";
import { num, ts } from "@/lib/format";

// Time & Sales feed. Seeds from REST (GET /trades/market/:id) then stays live off
// the `trade` socket event — previously that event only triggered a refetch and
// was never shown to the user (PROMPT §5.2 / §4.6).
export default function RecentTrades({
  socket,
  marketId,
}: {
  socket: Socket | null;
  marketId: string;
}) {
  const [trades, setTrades] = useState<Trade[]>([]);

  // seed + reset whenever the selected market changes
  useEffect(() => {
    let alive = true;
    api
      .marketTrades(marketId, 30)
      .then((list) => {
        if (alive) setTrades(list);
      })
      .catch(() => {
        if (alive) setTrades([]);
      });
    return () => {
      alive = false;
    };
  }, [marketId]);

  // live prints
  useEffect(() => {
    if (!socket) return;
    const onTrade = (payload: TradeEvent) => {
      if (payload.marketId !== marketId) return;
      setTrades((prev) => [payload.trade, ...prev].slice(0, 50));
    };
    socket.on("trade", onTrade);
    return () => {
      socket.off("trade", onTrade);
    };
  }, [socket, marketId]);

  return (
    <div className="glass-panel flex max-h-[280px] min-h-[160px] flex-col rounded-xl">
      <div className="flex items-center justify-between border-b border-outline-variant/30 bg-surface-low/80 px-4 py-3">
        <span className="label-xs text-on-surface-variant">Recent Trades</span>
        <span className="label-xs text-on-surface-variant">Price · Qty · Time</span>
      </div>
      <div className="no-scrollbar flex-1 overflow-y-auto p-2">
        {trades.length === 0 && (
          <p className="py-6 text-center text-sm text-on-surface-variant">
            No trades yet.
          </p>
        )}
        {trades.map((t) => (
          <div
            key={t.id}
            className="flex items-center justify-between border-b border-outline-variant/10 px-2 py-1.5 last:border-0"
          >
            <span
              className={`mono text-sm ${
                t.contractType === "YES" ? "text-emerald" : "text-rose"
              }`}
            >
              ₹{num(t.price)}
            </span>
            <span className="mono text-sm text-on-surface">{num(t.quantity)}</span>
            <span className="label-xs-n text-on-surface-variant">
              {t.contractType}
            </span>
            <span className="label-xs-n text-on-surface-variant">
              {ts(t.createdAt)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
