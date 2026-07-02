"use client";

import { useState } from "react";
import type { Order } from "@/lib/types";
import { api } from "@/lib/api";
import { num } from "@/lib/format";

export default function OrdersPanel({
  orders,
  onChanged,
}: {
  orders: Order[];
  onChanged: () => void;
}) {
  const [cancelling, setCancelling] = useState<string | null>(null);
  const open = orders.filter(
    (o) => o.status === "pending" || o.status === "partial",
  );

  async function cancel(id: string) {
    setCancelling(id);
    try {
      await api.cancelOrder(id);
      onChanged();
    } catch {
      /* the order-update socket event will reconcile if it did go through */
    } finally {
      setCancelling(null);
    }
  }

  return (
    <div className="glass-panel flex max-h-[250px] flex-1 flex-col rounded-xl">
      <div className="flex items-center justify-between border-b border-outline-variant/30 bg-surface-low/80 px-4 py-3">
        <span className="label-xs text-on-surface-variant">My Orders</span>
        <span className="label-xs rounded bg-surface-high px-2 py-0.5 text-on-surface-variant">
          {open.length} Pending
        </span>
      </div>
      <div className="no-scrollbar flex-1 overflow-y-auto p-3">
        {open.length === 0 && (
          <p className="py-4 text-center text-sm text-on-surface-variant">
            No open orders yet. Place an order and it shows here with a Cancel
            button.
          </p>
        )}
        {open.map((o) => (
          <div
            key={o.id}
            className="flex items-center justify-between border-b border-outline-variant/20 py-2 last:border-0"
          >
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span
                  className={`label-xs ${
                    o.side === "BUY" ? "text-emerald" : "text-rose"
                  }`}
                >
                  {o.side} {o.contractType}
                </span>
                <span className="data-md text-on-surface">
                  {num(o.quantity)} @ ₹{num(o.price)}
                </span>
              </div>
              <span className="label-xs-n text-on-surface-variant">
                Filled: {num(o.filledQuantity)}/{num(o.quantity)}
              </span>
            </div>
            <button
              onClick={() => cancel(o.id)}
              disabled={cancelling === o.id}
              className="flex items-center gap-1 rounded border border-outline-variant/50 px-2 py-1 label-xs text-on-surface-variant transition-colors hover:border-rose hover:text-rose disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[14px]">
                {cancelling === o.id ? "progress_activity" : "close"}
              </span>
              Cancel
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
