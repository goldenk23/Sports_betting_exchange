"use client";

import type { Position } from "@/lib/types";
import { inr, inrSigned, num } from "@/lib/format";

export default function PositionsTable({ positions }: { positions: Position[] }) {
  return (
    <section className="glass-panel flex h-full flex-col rounded-xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <h2 className="headline-md text-on-surface">Active Positions</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="label-xs border-b border-outline-variant/30 tracking-widest text-on-surface-variant">
              <th className="pb-3 pr-4 font-normal">Market</th>
              <th className="px-4 pb-3 text-center font-normal">Type</th>
              <th className="px-4 pb-3 text-right font-normal">Qty</th>
              <th className="px-4 pb-3 text-right font-normal">Entry</th>
              <th className="px-4 pb-3 text-right font-normal">Market</th>
              <th className="pb-3 pl-4 text-right font-normal">PnL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/10 text-sm">
            {positions.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-on-surface-variant">
                  No active positions.
                </td>
              </tr>
            )}
            {positions.map((p) => {
              const qty = num(p.quantity);
              const avg = num(p.averageEntryPrice);
              const cur =
                p.market?.lastTradePrice != null
                  ? num(p.market.lastTradePrice)
                  : avg;
              const pnl = (cur - avg) * qty;
              const isYes = p.contractType === "YES";
              return (
                <tr key={p.id} className="transition-colors hover:bg-surface-variant/20">
                  <td className="py-4 pr-4">
                    <div className="max-w-[220px] truncate font-medium text-on-surface">
                      {p.market?.title ?? p.marketId}
                    </div>
                    {p.market?.category && (
                      <div className="label-xs-n mt-1 text-on-surface-variant">
                        {p.market.category}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-4 text-center">
                    <span
                      className={`label-xs inline-block rounded border px-2 py-1 ${
                        isYes
                          ? "border-emerald/20 bg-emerald/10 text-emerald"
                          : "border-rose/20 bg-rose/10 text-rose"
                      }`}
                    >
                      {p.contractType}
                    </span>
                  </td>
                  <td className="mono px-4 py-4 text-right">{qty}</td>
                  <td className="mono px-4 py-4 text-right text-on-surface-variant">
                    {inr(avg)}
                  </td>
                  <td className="mono px-4 py-4 text-right text-on-surface">
                    {inr(cur)}
                  </td>
                  <td className="py-4 pl-4 text-right">
                    <span
                      className={`mono font-medium ${
                        pnl > 0
                          ? "text-emerald"
                          : pnl < 0
                            ? "text-rose"
                            : "text-on-surface-variant"
                      }`}
                    >
                      {inrSigned(pnl)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
