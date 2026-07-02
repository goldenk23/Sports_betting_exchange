"use client";

import { useState } from "react";
import type { Market } from "@/lib/types";
import { categoryIcon, pct } from "@/lib/format";

// Display helper: market categories come straight from the DB (often lowercase
// like "loadtest" / "c"), so Title-case them for readability without changing
// the underlying value used for filtering.
const titleCase = (s: string) =>
  s.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());

export default function Sidebar({
  markets,
  categories,
  selectedCategory,
  onSelectCategory,
  selectedMarketId,
  onSelectMarket,
  onDeposit,
  onWithdraw,
}: {
  markets: Market[];
  categories: string[];
  selectedCategory: string;
  onSelectCategory: (c: string) => void;
  selectedMarketId: string | null;
  onSelectMarket: (id: string) => void;
  onDeposit: () => void;
  onWithdraw: () => void;
}) {
  const [query, setQuery] = useState("");
  const byCategory =
    selectedCategory === "All"
      ? markets
      : markets.filter((m) => m.category === selectedCategory);
  const visible = query.trim()
    ? byCategory.filter((m) =>
        m.title.toLowerCase().includes(query.trim().toLowerCase()),
      )
    : byCategory;

  return (
    <aside className="fixed left-0 top-14 z-40 hidden h-[calc(100vh-56px)] w-[280px] flex-col gap-2 border-r border-outline-variant/20 bg-surface-low/50 p-2 backdrop-blur-lg lg:flex">
      {/* Wallet card */}
      <div className="glass-panel mb-2 rounded-xl p-4">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-outline-variant/50 bg-surface-high">
            <span
              className="material-symbols-outlined text-primary"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              account_balance_wallet
            </span>
          </div>
          <div>
            <div className="text-sm font-semibold text-on-surface">Active Wallet</div>
            <div className="label-xs text-on-surface-variant">Main Account</div>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onDeposit}
            className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-primary-container py-2 data-md text-on-primary-container transition-colors hover:bg-primary"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            Deposit
          </button>
          <button
            onClick={onWithdraw}
            className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-outline-variant/50 py-2 data-md text-on-surface transition-colors hover:border-primary hover:text-primary"
          >
            <span className="material-symbols-outlined text-[18px]">
              account_balance_wallet
            </span>
            Withdraw
          </button>
        </div>
      </div>

      {/* Categories */}
      <div className="label-xs px-3 py-2 text-on-surface-variant">Categories</div>
      <nav className="space-y-1">
        {categories.map((c) => {
          const active = c === selectedCategory;
          return (
            <button
              key={c}
              onClick={() => onSelectCategory(c)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-all ${
                active
                  ? "translate-x-1 bg-primary-container font-bold text-on-primary-container"
                  : "text-on-surface-variant hover:bg-surface-high/50"
              }`}
            >
              <span
                className="material-symbols-outlined"
                style={{ fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0" }}
              >
                {c === "All" ? "grid_view" : categoryIcon(c)}
              </span>
              <span className="text-sm">{c === "All" ? "All" : titleCase(c)}</span>
            </button>
          );
        })}
      </nav>

      {/* Markets in category */}
      <div className="label-xs px-3 pb-1 pt-3 text-on-surface-variant">
        Markets ({visible.length})
      </div>
      <div className="relative px-1 pb-1">
        <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[16px] text-outline">
          search
        </span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search markets…"
          className="w-full rounded-lg border border-outline-variant/30 bg-surface-lowest py-1.5 pl-9 pr-3 text-sm text-on-surface outline-none transition-colors focus:border-primary"
        />
      </div>
      <div className="no-scrollbar flex-1 space-y-1 overflow-y-auto">
        {visible.length === 0 && (
          <p className="px-3 py-2 text-sm text-on-surface-variant">
            {query.trim() ? "No markets match your search." : "No active markets."}
          </p>
        )}
        {visible.map((m) => {
          const active = m.id === selectedMarketId;
          return (
            <button
              key={m.id}
              onClick={() => onSelectMarket(m.id)}
              className={`flex w-full flex-col gap-1 rounded-lg border px-3 py-2 text-left transition-colors ${
                active
                  ? "border-primary/60 bg-surface-high/60"
                  : "border-transparent hover:border-outline-variant/40 hover:bg-surface-high/30"
              }`}
            >
              <span className="line-clamp-2 text-sm text-on-surface">{m.title}</span>
              <span className="flex items-center justify-between">
                <span className="label-xs text-on-surface-variant">{titleCase(m.category)}</span>
                {m.lastTradePrice != null && (
                  <span className="mono text-xs text-primary">
                    YES {pct(m.lastTradePrice)}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Footer */}
      <div className="mt-2 flex flex-col gap-1 border-t border-outline-variant/20 pt-2">
        {[
          { icon: "settings", label: "Settings" },
          { icon: "help", label: "Support" },
        ].map((f) => (
          <button
            key={f.label}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-on-surface-variant transition-colors hover:bg-surface-high/50 hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[20px]">{f.icon}</span>
            <span className="text-sm">{f.label}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
