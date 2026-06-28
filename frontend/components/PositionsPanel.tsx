"use client";

import type { Position } from "@/lib/types";
import { inr, inrSigned, num } from "@/lib/format";

export default function PositionsPanel({
  positions,
  currentPrice,
  onClose,
}: {
  positions: Position[];
  currentPrice: number | null;
  onClose: (p: Position) => void;
}) {
  return (
    <div className="glass-panel flex max-h-[300px] flex-1 flex-col rounded-xl">
      <div className="flex items-center justify-between border-b border-outline-variant/30 bg-surface-low/80 px-4 py-3">
        <span className="label-xs text-on-surface-variant">My Positions</span>
        <span className="label-xs rounded bg-surface-high px-2 py-0.5 text-on-surface-variant">
          {positions.length} Open
        </span>
      </div>
      <div className="no-scrollbar flex-1 space-y-2 overflow-y-auto p-3">
        {positions.length === 0 && (
          <p className="py-4 text-center text-sm text-on-surface-variant">
            No positions in this market.
          </p>
        )}
        {positions.map((pos) => {
          const qty = num(pos.quantity);
          const avg = num(pos.averageEntryPrice);
          const cur = currentPrice != null ? num(currentPrice) : avg;
          const unrealized = (cur - avg) * qty;
          const isYes = pos.contractType === "YES";
          return (
            <div
              key={pos.id}
              className="rounded-lg border border-outline-variant/30 bg-surface-lowest p-3"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`label-xs rounded border px-1.5 py-0.5 ${
                      isYes
                        ? "border-emerald/30 bg-emerald/20 text-emerald"
                        : "border-rose/30 bg-rose/20 text-rose"
                    }`}
                  >
                    {pos.contractType}
                  </span>
                  <span className="data-md text-on-surface">{qty} Qty</span>
                </div>
                <span
                  className={`data-md ${
                    unrealized > 0
                      ? "text-emerald"
                      : unrealized < 0
                        ? "text-rose"
                        : "text-on-surface-variant"
                  }`}
                >
                  {inrSigned(unrealized)}
                </span>
              </div>
              <div className="mt-2 flex justify-between label-xs-n text-on-surface-variant">
                <span>Avg: {inr(avg)}</span>
                <span>Cost: {inr(pos.totalCost)}</span>
              </div>
              <button
                onClick={() => onClose(pos)}
                className="label-xs mt-2 w-full rounded border border-outline-variant/50 py-1.5 text-on-surface transition-colors hover:bg-surface-variant/50"
              >
                Close Position
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
