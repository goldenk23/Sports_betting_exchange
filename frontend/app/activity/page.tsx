"use client";

import { useCallback, useEffect, useState } from "react";
import RequireAuth from "@/components/RequireAuth";
import TopNav from "@/components/TopNav";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/lib/socket";
import { inr, num, ts } from "@/lib/format";
import type { Trade } from "@/lib/types";

function ActivityInner() {
  const { token, user } = useAuth();
  const { connected } = useSocket(token);
  const [fills, setFills] = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setFills(await api.myTrades(100));
    } catch {
      setFills([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="min-h-screen pt-14">
      <TopNav connected={connected} />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="headline-md mb-6 text-on-surface">Activity — My Fills</h1>

        <section className="glass-panel flex flex-col rounded-xl p-6">
          <div className="mb-4 flex items-center justify-between border-b border-outline-variant/30 pb-4">
            <span className="label-xs text-on-surface-variant">
              Executed Trades
            </span>
            <span className="label-xs text-on-surface-variant">{fills.length}</span>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-on-surface-variant">
              Loading…
            </p>
          ) : fills.length === 0 ? (
            <p className="py-8 text-center text-sm text-on-surface-variant">
              No fills yet. Your executed trades will appear here.
            </p>
          ) : (
            <div className="flex flex-col">
              {fills.map((t) => {
                const side = t.buyerId === user?.id ? "BUY" : "SELL";
                const notional = num(t.price) * num(t.quantity);
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between border-b border-outline-variant/10 py-3 last:border-0"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`label-xs rounded-full px-2 py-0.5 ${
                          side === "BUY"
                            ? "bg-emerald/10 text-emerald"
                            : "bg-rose/10 text-rose"
                        }`}
                      >
                        {side} {t.contractType}
                      </span>
                      <span className="mono text-sm text-on-surface">
                        {num(t.quantity)} @ ₹{num(t.price)}
                      </span>
                    </div>
                    <div className="text-right">
                      <div className="mono text-sm text-on-surface">
                        {inr(notional)}
                      </div>
                      <div className="label-xs-n text-on-surface-variant">
                        {ts(t.createdAt)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default function ActivityPage() {
  return (
    <RequireAuth>
      <ActivityInner />
    </RequireAuth>
  );
}
