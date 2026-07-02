"use client";

import type { Settlement } from "@/lib/types";
import { inr, num, ts } from "@/lib/format";

// Resolved-market outcomes (GET /settlements): winning side + total payout.
export default function SettlementsList({
  settlements,
}: {
  settlements: Settlement[];
}) {
  return (
    <section className="glass-panel flex h-full flex-col rounded-xl p-6">
      <h2 className="headline-md mb-6 text-on-surface">Settlements</h2>

      {settlements.length === 0 ? (
        <p className="py-6 text-center text-sm text-on-surface-variant">
          No settled markets yet.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {settlements.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between rounded-lg border border-outline-variant/10 bg-surface-container/30 p-4"
            >
              <div className="min-w-0">
                <div className="mb-1 truncate text-sm font-medium text-on-surface">
                  {s.market?.title ?? s.marketId}
                </div>
                <div className="label-xs-n text-on-surface-variant">
                  {ts(s.createdAt)} · {num(s.totalPositions)} positions
                </div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span
                  className={`label-xs rounded-full px-2 py-0.5 ${
                    s.resolution
                      ? "bg-emerald/10 text-emerald"
                      : "bg-rose/10 text-rose"
                  }`}
                >
                  {s.resolution ? "YES" : "NO"} won
                </span>
                <span className="mono text-sm text-on-surface">
                  {inr(s.totalPayout)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
