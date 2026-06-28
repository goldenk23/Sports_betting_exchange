"use client";

import { useState } from "react";
import type { Order } from "@/lib/types";
import { api } from "@/lib/api";
import { num } from "@/lib/format";

type Tab = "Open" | "Filled" | "Cancelled";

const STATUS_BY_TAB: Record<Tab, Order["status"][]> = {
  Open: ["pending", "partial"],
  Filled: ["filled"],
  Cancelled: ["cancelled", "expired"],
};

const STATUS_LABEL: Record<Order["status"], { text: string; color: string }> = {
  pending: { text: "Pending", color: "text-amber" },
  partial: { text: "Partial", color: "text-amber" },
  filled: { text: "Filled", color: "text-primary" },
  cancelled: { text: "Cancelled", color: "text-on-surface-variant" },
  expired: { text: "Expired", color: "text-on-surface-variant" },
};

export default function OrderHistory({
  orders,
  onChanged,
}: {
  orders: Order[];
  onChanged: () => void;
}) {
  const [tab, setTab] = useState<Tab>("Open");
  const list = orders.filter((o) => STATUS_BY_TAB[tab].includes(o.status));

  async function cancel(id: string) {
    try {
      await api.cancelOrder(id);
      onChanged();
    } catch {
      /* ignore */
    }
  }

  return (
    <section className="glass-panel flex h-full flex-col rounded-xl p-6">
      <div className="mb-6 flex items-center justify-between border-b border-outline-variant/30 pb-4">
        <h2 className="headline-md text-on-surface">Order History</h2>
        <div className="flex gap-4">
          {(Object.keys(STATUS_BY_TAB) as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`label-xs border-b-2 pb-1 tracking-widest transition-colors ${
                tab === t
                  ? "border-primary text-primary"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {list.length === 0 && (
          <p className="py-6 text-center text-sm text-on-surface-variant">
            No {tab.toLowerCase()} orders.
          </p>
        )}
        {list.map((o) => {
          const st = STATUS_LABEL[o.status];
          return (
            <div
              key={o.id}
              className="flex items-center justify-between rounded-lg border border-outline-variant/10 bg-surface-container/30 p-4 transition-colors hover:border-outline-variant/30"
            >
              <div className="flex items-center gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-high text-on-surface-variant">
                  <span className="material-symbols-outlined text-sm">schedule</span>
                </div>
                <div>
                  <div className="mb-1 text-sm font-medium text-on-surface">
                    Limit {o.side} ({o.contractType}) —{" "}
                    {o.market?.title ?? o.marketId}
                  </div>
                  <div className="label-xs-n mono text-on-surface-variant">
                    {num(o.quantity)} qty @ ₹{num(o.price)} · filled{" "}
                    {num(o.filledQuantity)}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className={`mb-1 text-sm font-medium ${st.color}`}>{st.text}</div>
                {(o.status === "pending" || o.status === "partial") && (
                  <button
                    onClick={() => cancel(o.id)}
                    className="label-xs-n text-on-surface-variant transition-colors hover:text-rose"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
