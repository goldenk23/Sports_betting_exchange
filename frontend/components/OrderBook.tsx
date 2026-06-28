"use client";

import { useMemo } from "react";
import type { ContractType, SideBook } from "@/lib/types";
import { num } from "@/lib/format";

type Row = { price: number; quantity: number; total: number };

export default function OrderBook({
  book,
  contract,
  onContractChange,
  onPickPrice,
}: {
  book: SideBook;
  contract: ContractType;
  onContractChange: (c: ContractType) => void;
  onPickPrice: (price: number) => void;
}) {
  const { asks, bids, maxQty, spread } = useMemo(() => {
    // bids desc (best first), asks asc (best first) — guaranteed by backend, but sort defensively.
    const bidsSorted = [...book.bids].sort((a, b) => num(b.price) - num(a.price));
    const asksSorted = [...book.asks].sort((a, b) => num(a.price) - num(b.price));

    const cumulative = (levels: typeof book.bids): Row[] => {
      const rows: Row[] = [];
      let total = 0;
      for (const l of levels) {
        total += num(l.quantity);
        rows.push({ price: num(l.price), quantity: num(l.quantity), total });
      }
      return rows;
    };

    const bidRows = cumulative(bidsSorted);
    const askRows = cumulative(asksSorted);

    const maxQ = Math.max(
      1,
      ...bidRows.map((r) => r.quantity),
      ...askRows.map((r) => r.quantity),
    );
    const bestAsk = askRows[0]?.price;
    const bestBid = bidRows[0]?.price;
    const sp =
      bestAsk != null && bestBid != null ? bestAsk - bestBid : null;

    return { asks: askRows, bids: bidRows, maxQty: maxQ, spread: sp };
  }, [book]);

  return (
    <div className="glass-panel flex min-h-[400px] flex-1 flex-col overflow-hidden rounded-xl">
      <div className="flex items-center justify-between border-b border-outline-variant/30 bg-surface-low/80 px-4 py-3">
        <span className="label-xs text-on-surface-variant">Order Book</span>
        <div className="flex overflow-hidden rounded border border-outline-variant/40">
          {(["YES", "NO"] as ContractType[]).map((c) => (
            <button
              key={c}
              onClick={() => onContractChange(c)}
              className={`label-xs px-3 py-1 transition-colors ${
                contract === c
                  ? c === "YES"
                    ? "bg-emerald text-[#0e0e10]"
                    : "bg-rose text-white"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="flex border-b border-outline-variant/20 bg-surface-lowest px-4 py-2 label-xs text-on-surface-variant">
        <div className="flex-1">Price (₹)</div>
        <div className="flex-1 text-right">Size</div>
        <div className="flex-1 text-right">Total</div>
      </div>

      <div className="no-scrollbar flex flex-1 flex-col overflow-y-auto data-md">
        {/* Asks — render worst (highest) at top, best (lowest) adjacent to spread */}
        <div className="flex flex-col-reverse">
          {asks.map((r) => (
            <Level
              key={`a-${r.price}`}
              row={r}
              side="ask"
              maxQty={maxQty}
              onClick={() => onPickPrice(r.price)}
            />
          ))}
        </div>

        <div className="flex items-center justify-center border-y border-outline-variant/30 bg-surface-container/50 py-2">
          <span className="label-xs-n text-on-surface-variant">
            {spread != null ? `Spread: ₹${spread.toFixed(2)}` : "No spread"}
          </span>
        </div>

        {/* Bids — best (highest) at top */}
        <div className="flex flex-col">
          {bids.map((r) => (
            <Level
              key={`b-${r.price}`}
              row={r}
              side="bid"
              maxQty={maxQty}
              onClick={() => onPickPrice(r.price)}
            />
          ))}
        </div>

        {asks.length === 0 && bids.length === 0 && (
          <div className="flex flex-1 items-center justify-center py-10 text-sm text-on-surface-variant">
            No open orders on this book.
          </div>
        )}
      </div>
    </div>
  );
}

function Level({
  row,
  side,
  maxQty,
  onClick,
}: {
  row: Row;
  side: "ask" | "bid";
  maxQty: number;
  onClick: () => void;
}) {
  const width = `${Math.min(100, (row.quantity / maxQty) * 100)}%`;
  return (
    <button
      onClick={onClick}
      className="relative flex px-4 py-1 text-left transition-colors hover:bg-surface-variant/30"
    >
      <span
        className="absolute right-0 top-0 bottom-0 z-0"
        style={{
          width,
          backgroundColor:
            side === "ask" ? "rgba(244,63,94,0.1)" : "rgba(16,185,129,0.1)",
        }}
      />
      <span
        className={`relative z-10 flex-1 ${
          side === "ask" ? "text-rose" : "text-emerald"
        }`}
      >
        {row.price}
      </span>
      <span className="relative z-10 flex-1 text-right text-on-surface">
        {row.quantity}
      </span>
      <span className="relative z-10 flex-1 text-right text-on-surface-variant">
        {row.total}
      </span>
    </button>
  );
}
