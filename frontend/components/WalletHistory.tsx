"use client";

import type { Transaction } from "@/lib/types";
import { inrSigned, num, ts } from "@/lib/format";

// Map a transaction type to an icon + tone.
function visual(type: string, amount: number) {
  switch (type) {
    case "deposit":
      return { icon: "arrow_downward", tone: "emerald" };
    case "withdrawal":
      return { icon: "arrow_upward", tone: "rose" };
    case "trade_settlement":
    case "market_settlement":
      return { icon: "done_all", tone: "primary" };
    case "order_lock":
    case "order_unlock":
      return { icon: "lock", tone: "neutral" };
    case "fee":
      return { icon: "receipt_long", tone: "rose" };
    default:
      return { icon: "swap_horiz", tone: amount >= 0 ? "emerald" : "neutral" };
  }
}

const TONE: Record<string, string> = {
  emerald: "bg-emerald/10 text-emerald",
  rose: "bg-rose/10 text-rose",
  primary: "bg-primary/10 text-primary",
  neutral: "bg-surface-high text-on-surface-variant",
};

const label = (type: string) =>
  type
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

function downloadCsv(txns: Transaction[]) {
  const header = ["id", "type", "amount", "balanceAfter", "referenceId", "createdAt"];
  const rows = txns.map((t) =>
    [t.id, t.type, num(t.amount), num(t.balanceAfter), t.referenceId ?? "", t.createdAt]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(","),
  );
  const blob = new Blob([[header.join(","), ...rows].join("\n")], {
    type: "text/csv",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `velocity-statement-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function WalletHistory({ txns }: { txns: Transaction[] }) {
  return (
    <section className="glass-panel flex h-full flex-col rounded-xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <h2 className="headline-md text-on-surface">Wallet History</h2>
      </div>

      <div className="flex max-h-[600px] flex-col gap-4 overflow-y-auto pr-2">
        {txns.length === 0 && (
          <p className="py-6 text-center text-sm text-on-surface-variant">
            No transactions yet.
          </p>
        )}
        {txns.map((t) => {
          const amt = num(t.amount);
          const v = visual(t.type, amt);
          return (
            <div
              key={t.id}
              className="flex items-start gap-3 border-b border-outline-variant/10 pb-4"
            >
              <div
                className={`mt-1 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${TONE[v.tone]}`}
              >
                <span className="material-symbols-outlined text-sm">{v.icon}</span>
              </div>
              <div className="flex-grow">
                <div className="mb-1 flex items-start justify-between">
                  <span className="text-sm font-medium text-on-surface">
                    {label(t.type)}
                  </span>
                  <span
                    className={`mono font-medium ${
                      amt > 0
                        ? "text-emerald"
                        : amt < 0
                          ? "text-rose"
                          : "text-on-surface"
                    }`}
                  >
                    {inrSigned(amt)}
                  </span>
                </div>
                <div className="label-xs-n flex items-center justify-between text-on-surface-variant">
                  <span className="mono opacity-70">
                    {t.referenceId ? `Ref: ${t.referenceId}` : ""}
                  </span>
                  <span>{ts(t.createdAt)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <button
        onClick={() => downloadCsv(txns)}
        disabled={txns.length === 0}
        className="mt-4 w-full rounded-lg border border-outline-variant/30 py-2 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container/50 disabled:opacity-50"
      >
        Download Statement
      </button>
    </section>
  );
}
