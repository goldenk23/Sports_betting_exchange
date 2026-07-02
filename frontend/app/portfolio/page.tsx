"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import RequireAuth from "@/components/RequireAuth";
import TopNav from "@/components/TopNav";
import PortfolioOverview from "@/components/PortfolioOverview";
import PositionsTable from "@/components/PositionsTable";
import OrderHistory from "@/components/OrderHistory";
import WalletHistory from "@/components/WalletHistory";
import SettlementsList from "@/components/SettlementsList";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useWallet } from "@/context/WalletContext";
import { useSocket } from "@/lib/socket";
import { num } from "@/lib/format";
import type { Order, Position, Settlement, Transaction } from "@/lib/types";

function PortfolioInner() {
  const { token } = useAuth();
  const { wallet } = useWallet();
  const { connected } = useSocket(token);

  const [positions, setPositions] = useState<Position[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);

  const load = useCallback(async () => {
    const [pos, ord, tx, setl] = await Promise.all([
      api.positions().catch(() => []),
      api.myOrders().catch(() => []),
      api.transactions().catch(() => []),
      api.settlements().catch(() => []),
    ]);
    setPositions(pos);
    setOrders(ord);
    setTxns(tx);
    setSettlements(setl);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const { netWorth, dayPnl, allTimePnl } = useMemo(() => {
    const balance = num(wallet?.balance);
    const locked = num(wallet?.lockedBalance);

    const unrealized = positions.reduce((sum, p) => {
      const qty = num(p.quantity);
      const avg = num(p.averageEntryPrice);
      const cur = p.market?.lastTradePrice != null ? num(p.market.lastTradePrice) : avg;
      return sum + (cur - avg) * qty;
    }, 0);

    const allTime = positions.reduce((s, p) => s + num(p.realizedPnl), 0);

    // Day PnL — today's settlement/fee transactions (signed). Approximate (see PROMPT §6.3).
    const today = new Date().toDateString();
    const day = txns
      .filter(
        (t) =>
          ["trade_settlement", "market_settlement", "fee"].includes(t.type) &&
          new Date(t.createdAt).toDateString() === today,
      )
      .reduce((s, t) => s + num(t.amount), 0);

    return {
      netWorth: balance + locked + unrealized,
      dayPnl: day,
      allTimePnl: allTime,
    };
  }, [wallet, positions, txns]);

  return (
    <div className="min-h-screen pt-14">
      <TopNav connected={connected} />
      <main className="mx-auto grid max-w-7xl grid-cols-12 gap-3 px-4 py-8">
        <PortfolioOverview
          netWorth={netWorth}
          dayPnl={dayPnl}
          allTimePnl={allTimePnl}
        />

        <div className="col-span-12 flex flex-col gap-6 lg:col-span-8">
          <PositionsTable positions={positions} />
          <OrderHistory orders={orders} onChanged={load} />
        </div>

        <div className="col-span-12 mt-8 flex flex-col gap-6 lg:col-span-4 lg:mt-0">
          <WalletHistory txns={txns} />
          <SettlementsList settlements={settlements} />
        </div>
      </main>
    </div>
  );
}

export default function PortfolioPage() {
  return (
    <RequireAuth>
      <PortfolioInner />
    </RequireAuth>
  );
}
