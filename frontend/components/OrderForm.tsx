"use client";

import { useEffect, useMemo, useState } from "react";
import type { ContractType, Side } from "@/lib/types";
import { api, ApiError } from "@/lib/api";
import { inr, num } from "@/lib/format";
import { useWallet } from "@/context/WalletContext";

// ponytail: the Stitch mockup shows a single "YES(BUY)/NO(SELL)" toggle, but the
// backend takes independent side (BUY/SELL) AND contractType (YES/NO) — 4 combos.
// Collapsing them would silently drop BUY-NO / SELL-YES. So the segmented control
// drives contractType (and recolors the form, matching the design) and a small
// BUY/SELL selector drives side. Total-cost formula follows the spec.

export default function OrderForm({
  marketId,
  contract,
  onContractChange,
  presetPrice,
  onPlaced,
}: {
  marketId: string;
  contract: ContractType;
  onContractChange: (c: ContractType) => void;
  presetPrice: number | null;
  onPlaced: () => void;
}) {
  const { wallet, refresh: refreshWallet } = useWallet();
  const [side, setSide] = useState<Side>("BUY");
  const [price, setPrice] = useState<string>(presetPrice ? String(presetPrice) : "50");
  const [qty, setQty] = useState<string>("10");
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // reflect a price clicked in the order book
  useEffect(() => {
    if (presetPrice != null) setPrice(String(presetPrice));
  }, [presetPrice]);

  const isYes = contract === "YES";
  const accent = isYes ? "#10b981" : "#f43f5e";

  const p = num(price);
  const q = num(qty);
  const costPerUnit = side === "BUY" ? p : 100 - p;
  const totalCost = costPerUnit * q;
  const payout = 100 * q;

  // ponytail: mirrors backend TRADING_CONSTANTS.DEFAULT_FEE_PERCENTAGE (1%,
  // overridable via TRADING_FEE_PERCENTAGE env). The backend charges the fee to
  // the SELLER only (settleTrade: seller gets tradeAmount − fee; buyer pays just
  // the locked amount). So a BUY genuinely incurs no fee. Ceiling: assumes the
  // whole order fills at `price`; partial fills / better maker prices make the
  // real fee a touch lower. Upgrade path: expose the rate via a config endpoint.
  const FEE_PCT = 0.01;
  const fee = side === "SELL" ? p * q * FEE_PCT : 0;
  const netProceeds = side === "SELL" ? p * q - fee : 0;

  const available = num(wallet?.balance);
  const maxQty = useMemo(() => {
    if (costPerUnit <= 0) return 0;
    return Math.max(0, Math.floor(available / costPerUnit));
  }, [available, costPerUnit]);

  function step(setter: (v: string) => void, current: string, delta: number, min: number, max: number) {
    const next = Math.min(max, Math.max(min, num(current) + delta));
    setter(String(next));
  }

  function setQtyPct(pct: number) {
    setQty(String(Math.max(0, Math.floor((maxQty * pct) / 100))));
  }

  async function submit() {
    setMsg(null);
    if (p < 1 || p > 99) {
      setMsg({ ok: false, text: "Price must be between ₹1 and ₹99." });
      return;
    }
    if (!Number.isInteger(q) || q < 1 || q > 10000) {
      setMsg({ ok: false, text: "Quantity must be a whole number 1–10000." });
      return;
    }
    setPending(true);
    try {
      const { trades } = await api.placeOrder({
        marketId,
        side,
        contractType: contract,
        price: p,
        quantity: q,
      });
      const filled = trades.reduce((s, t) => s + num(t.quantity), 0);
      setMsg({
        ok: true,
        text: filled > 0 ? `Order placed — ${filled} filled instantly.` : "Order placed.",
      });
      refreshWallet();
      onPlaced();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof ApiError ? err.message : "Order failed." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="glass-panel flex flex-col gap-4 rounded-xl p-4">
      {/* Contract segmented toggle */}
      <div className="relative flex rounded-lg border border-outline-variant/30 bg-surface-lowest p-1">
        <span
          className="absolute inset-y-1 z-0 w-[calc(50%-4px)] rounded shadow-sm transition-all duration-300"
          style={{ backgroundColor: accent, left: isYes ? 4 : "calc(50% + 2px)" }}
        />
        {(["YES", "NO"] as ContractType[]).map((c) => {
          const active = c === contract;
          return (
            <button
              key={c}
              onClick={() => onContractChange(c)}
              className={`relative z-10 flex-1 py-2 text-center data-md transition-colors ${
                active
                  ? c === "YES"
                    ? "text-[#0e0e10]"
                    : "text-white"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {c}
            </button>
          );
        })}
      </div>

      {/* Side selector */}
      <div className="flex gap-2">
        {(["BUY", "SELL"] as Side[]).map((s) => (
          <button
            key={s}
            onClick={() => setSide(s)}
            className={`label-xs flex-1 rounded border py-2 transition-colors ${
              side === s
                ? "border-primary bg-primary-container/20 text-primary"
                : "border-outline-variant/40 text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Price */}
      <Stepper
        label="Price"
        value={price}
        prefix="₹"
        onChange={setPrice}
        onStep={(d) => step(setPrice, price, d, 1, 99)}
      />

      {/* Quantity */}
      <Stepper
        label="Quantity"
        value={qty}
        onChange={setQty}
        onStep={(d) => step(setQty, qty, d, 1, 10000)}
      />

      {/* % slider */}
      <div className="py-1">
        <div className="flex gap-1">
          {[0, 25, 50, 75, 100].map((pct) => (
            <button
              key={pct}
              onClick={() => setQtyPct(pct)}
              className="label-xs flex-1 rounded border border-outline-variant/30 py-1 text-on-surface-variant transition-colors hover:border-primary hover:text-primary"
            >
              {pct === 100 ? "Max" : `${pct}%`}
            </button>
          ))}
        </div>
        <p className="mt-2 label-xs-n text-on-surface-variant">
          Max affordable: <span className="mono">{maxQty}</span>
        </p>
      </div>

      {/* Summary */}
      <div className="flex flex-col gap-2 rounded-lg border border-outline-variant/20 bg-surface-lowest p-3">
        <Row label={side === "BUY" ? "Total Cost" : "Collateral Locked"} value={inr(totalCost)} />
        <Row label="Potential Payout" value={inr(payout)} accent />
        <Row
          label={`Fee (1%${side === "BUY" ? " — seller pays" : ""})`}
          value={inr(fee)}
          muted
        />
        {side === "SELL" && (
          <Row label="Est. Net Proceeds" value={inr(netProceeds)} />
        )}
      </div>

      {msg && (
        <p
          className={`rounded border px-3 py-2 text-sm ${
            msg.ok
              ? "border-primary/40 bg-primary/10 text-primary"
              : "border-error/40 bg-error/10 text-error"
          }`}
        >
          {msg.text}
        </p>
      )}

      <button
        onClick={submit}
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-lg py-3 data-lg font-bold transition-all hover:brightness-110 disabled:opacity-60"
        style={{
          backgroundColor: accent,
          color: isYes ? "#0e0e10" : "#ffffff",
          boxShadow: `0 10px 15px -3px ${accent}33`,
        }}
      >
        {pending ? (
          <span className="material-symbols-outlined animate-spin text-[20px]">
            progress_activity
          </span>
        ) : (
          `PLACE ${side} ${contract} ORDER`
        )}
      </button>
    </div>
  );
}

function Stepper({
  label,
  value,
  prefix,
  onChange,
  onStep,
}: {
  label: string;
  value: string;
  prefix?: string;
  onChange: (v: string) => void;
  onStep: (delta: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="label-xs text-on-surface-variant">{label}</label>
      <div className="flex overflow-hidden rounded-lg border border-outline-variant/50 bg-surface-container focus-within:border-primary">
        {prefix && (
          <div className="flex items-center justify-center border-r border-outline-variant/50 bg-surface-high px-3 data-md text-on-surface-variant">
            {prefix}
          </div>
        )}
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent px-3 py-2 text-right outline-none data-lg text-on-surface"
        />
        <div className="flex w-8 flex-col border-l border-outline-variant/50">
          <button
            onClick={() => onStep(1)}
            className="flex flex-1 items-center justify-center border-b border-outline-variant/50 bg-surface-high transition-colors hover:bg-surface-variant"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
          </button>
          <button
            onClick={() => onStep(-1)}
            className="flex flex-1 items-center justify-center bg-surface-high transition-colors hover:bg-surface-variant"
          >
            <span className="material-symbols-outlined text-[16px]">remove</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  accent,
  muted,
}: {
  label: string;
  value: string;
  accent?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="label-xs text-on-surface-variant">{label}</span>
      <span
        className={`data-md ${
          accent ? "text-primary" : muted ? "text-on-surface-variant/60" : "text-on-surface"
        }`}
      >
        {value}
      </span>
    </div>
  );
}
