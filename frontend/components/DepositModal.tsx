"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { useWallet } from "@/context/WalletContext";
import { inr, inrSigned, num, ts } from "@/lib/format";
import type { Transaction } from "@/lib/types";

type Mode = "deposit" | "withdraw";

// One wallet modal for everything: Deposit / Withdraw tabs + recent transactions,
// so the two actions sit together and history is reachable from the trade screen.
export default function DepositModal({
  mode,
  onClose,
}: {
  mode: Mode; // initial tab
  onClose: () => void;
}) {
  const { wallet, setWallet } = useWallet();
  const [tab, setTab] = useState<Mode>(mode);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [txns, setTxns] = useState<Transaction[]>([]);

  const isDeposit = tab === "deposit";

  const loadTxns = () =>
    api
      .transactions()
      .then((t) => setTxns(t.slice(0, 6)))
      .catch(() => setTxns([]));

  useEffect(() => {
    loadTxns();
  }, []);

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
      setAmount("");
      setError(null);
      await loadTxns(); // keep the modal open so the new transaction is visible
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Transaction failed.");
    } finally {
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
          <h2 className="headline-md text-on-surface">Wallet</h2>
          <button
            onClick={onClose}
            className="text-on-surface-variant hover:text-on-surface"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Deposit / Withdraw tabs — co-located so both are easy to find */}
        <div className="mb-4 flex rounded-lg border border-outline-variant/30 bg-surface-lowest p-1">
          {(["deposit", "withdraw"] as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => {
                setTab(m);
                setError(null);
              }}
              className={`flex-1 rounded py-2 data-md capitalize transition-colors ${
                tab === m
                  ? "bg-primary-container text-on-primary-container"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {wallet && (
          <div className="mb-4 flex justify-between text-sm text-on-surface-variant">
            <span>
              Available:{" "}
              <span className="mono text-primary">{inr(wallet.balance)}</span>
            </span>
            <span>
              Locked:{" "}
              <span className="mono">{inr(wallet.lockedBalance)}</span>
            </span>
          </div>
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

        {/* Recent transactions — so history is reachable from the trade screen */}
        <div className="mt-5 border-t border-outline-variant/20 pt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="label-xs text-on-surface-variant">
              Recent Transactions
            </span>
            <Link
              href="/portfolio"
              onClick={onClose}
              className="label-xs-n text-primary hover:underline"
            >
              View all
            </Link>
          </div>
          {txns.length === 0 ? (
            <p className="py-2 text-center text-sm text-on-surface-variant">
              No transactions yet.
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              {txns.map((t) => {
                const amt = num(t.amount);
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between py-1"
                  >
                    <span className="label-xs-n text-on-surface-variant">
                      {t.type
                        .split("_")
                        .map((w) => w[0].toUpperCase() + w.slice(1))
                        .join(" ")}
                    </span>
                    <span className="label-xs-n text-on-surface-variant/70">
                      {ts(t.createdAt)}
                    </span>
                    <span
                      className={`mono text-sm ${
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
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
