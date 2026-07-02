"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useWallet } from "@/context/WalletContext";
import { useAuth } from "@/context/AuthContext";
import { inr } from "@/lib/format";
import DepositModal from "./DepositModal";

const LINKS = [
  { href: "/trade", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/activity", label: "Activity" },
  { href: "/admin", label: "Admin" },
];

export default function TopNav({ connected }: { connected: boolean }) {
  const pathname = usePathname();
  const { wallet } = useWallet();
  const { user, logout } = useAuth();
  const [showWithdraw, setShowWithdraw] = useState(false);

  return (
    <>
      <nav className="fixed top-0 z-50 flex h-14 w-full items-center justify-between border-b border-outline-variant/30 bg-surface/60 px-3 backdrop-blur-xl">
        <div className="flex items-center gap-6">
          <Link href="/trade" className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-primary">speed</span>
            <span className="headline-md font-bold tracking-tight text-primary">
              Velocity
            </span>
          </Link>
          <div className="hidden gap-4 md:flex">
            {LINKS.filter(
              (l) => l.href !== "/admin" || user?.role === "admin",
            ).map((l) => {
              const active = pathname === l.href;
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`label-xs flex h-14 items-center border-b-2 transition-colors ${
                    active
                      ? "border-primary font-bold text-primary"
                      : "border-transparent text-on-surface-variant hover:text-primary"
                  }`}
                >
                  {l.label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 rounded-full border border-outline-variant/50 bg-surface-high px-2 py-1">
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? "animate-pulse bg-primary" : "bg-outline"
              }`}
            />
            <span className="label-xs-n text-on-surface-variant">
              {connected ? "Connected" : "Reconnecting…"}
            </span>
          </div>

          <div className="hidden items-center gap-4 border-r border-outline-variant/50 pr-4 lg:flex">
            <div className="flex flex-col items-end leading-none">
              <span className="label-xs text-on-surface-variant">Available</span>
              <span className="mono mt-1 text-sm text-primary">
                {inr(wallet?.balance ?? 0)}
              </span>
            </div>
            <div className="flex flex-col items-end leading-none">
              <span className="label-xs text-on-surface-variant">Locked</span>
              <span className="mono mt-1 text-sm text-on-surface-variant">
                {inr(wallet?.lockedBalance ?? 0)}
              </span>
            </div>
          </div>

          <Link
            href="/activity"
            title="Notifications"
            className="text-on-surface-variant transition-colors hover:text-primary"
          >
            <span className="material-symbols-outlined">notifications</span>
          </Link>
          <button
            onClick={() => setShowWithdraw(true)}
            title="Withdraw"
            className="text-on-surface-variant transition-colors hover:text-primary"
          >
            <span className="material-symbols-outlined">account_balance_wallet</span>
          </button>
          <button
            onClick={logout}
            title={`Logout ${user?.name ?? ""}`}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-outline-variant/50 bg-surface-high text-sm font-semibold uppercase text-primary"
          >
            {user?.name?.[0] ?? "?"}
          </button>
        </div>
      </nav>

      {showWithdraw && (
        <DepositModal mode="withdraw" onClose={() => setShowWithdraw(false)} />
      )}
    </>
  );
}
