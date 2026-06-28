"use client";

import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useWallet } from "@/context/WalletContext";
import { inr } from "@/lib/format";

export default function DepositModal({
  mode,
  onClose,
}: {
  mode: "deposit" | "withdraw";
  onClose: () => void;
}) {
  const { wallet, setWallet } = useWallet();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const isDeposit = mode === "deposit";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 1 || value > 1_000_000) {
      setError("Enter an amount between ₹1 and ₹1,000,000.");
      return;
    }
    if (!isDeposit && wallet && value > Number(wallet.balance)) {
      setError("Amount exceeds available balance.");
      return;
    }
    setPending(true);
    try {
      const updated = isDeposit
        ? await api.deposit(value)
        : await api.withdraw(value);
      setWallet(updated);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Transaction failed.");
      setPending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="glass-modal w-full max-w-sm rounded-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="headline-md text-on-surface">
            {isDeposit ? "Deposit Funds" : "Withdraw Funds"}
          </h2>
          <button
            onClick={onClose}
            className="text-on-surface-variant hover:text-on-surface"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {wallet && (
          <p className="mb-4 text-sm text-on-surface-variant">
            Available:{" "}
            <span className="mono text-primary">{inr(wallet.balance)}</span>
          </p>
        )}

        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex overflow-hidden rounded-lg border border-outline-variant/50 bg-surface-container focus-within:border-primary">
            <div className="flex items-center justify-center border-r border-outline-variant/50 bg-surface-high px-3 text-on-surface-variant mono">
              ₹
            </div>
            <input
              autoFocus
              type="number"
              min={1}
              max={1_000_000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full bg-transparent px-3 py-2 text-right outline-none data-lg text-on-surface"
            />
          </div>

          <div className="flex gap-2">
            {[500, 1000, 5000, 10000].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setAmount(String(v))}
                className="label-xs flex-1 rounded border border-outline-variant/40 py-1.5 text-on-surface-variant transition-colors hover:border-primary hover:text-primary"
              >
                ₹{v >= 1000 ? `${v / 1000}k` : v}
              </button>
            ))}
          </div>

          {error && (
            <p className="rounded border border-error/40 bg-error/10 px-3 py-2 text-sm text-error">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="flex h-11 items-center justify-center rounded-lg bg-primary font-semibold text-[#002113] transition-all hover:bg-primary-fixed disabled:opacity-60"
          >
            {pending ? (
              <span className="material-symbols-outlined animate-spin text-[20px]">
                progress_activity
              </span>
            ) : isDeposit ? (
              "Confirm Deposit"
            ) : (
              "Confirm Withdrawal"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
