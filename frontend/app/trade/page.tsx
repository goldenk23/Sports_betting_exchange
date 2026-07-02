"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import RequireAuth from "@/components/RequireAuth";
import TopNav from "@/components/TopNav";
import Sidebar from "@/components/Sidebar";
import MarketHeader from "@/components/MarketHeader";
import OrderBook from "@/components/OrderBook";
import OrderForm from "@/components/OrderForm";
import RecentTrades from "@/components/RecentTrades";
import PositionsPanel from "@/components/PositionsPanel";
import OrdersPanel from "@/components/OrdersPanel";
import DepositModal from "@/components/DepositModal";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/lib/socket";
import { num } from "@/lib/format";
import type {
  ContractType,
  Market,
  MarketOrderBook,
  Order,
  OrderBookUpdate,
  Position,
} from "@/lib/types";

const EMPTY_BOOK: MarketOrderBook = {
  YES: { bids: [], asks: [] },
  NO: { bids: [], asks: [] },
};

function TradeInner() {
  const { token } = useAuth();
  const { socket, connected } = useSocket(token);

  const [markets, setMarkets] = useState<Market[]>([]);
  const [category, setCategory] = useState("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [contract, setContract] = useState<ContractType>("YES");
  const [book, setBook] = useState<MarketOrderBook>(EMPTY_BOOK);
  const [positions, setPositions] = useState<Position[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [presetPrice, setPresetPrice] = useState<number | null>(null);
  const [walletModal, setWalletModal] = useState<null | "deposit" | "withdraw">(null);
  const [toast, setToast] = useState<string | null>(null);

  const selectedMarket = useMemo(
    () => markets.find((m) => m.id === selectedId) ?? null,
    [markets, selectedId],
  );

  const categories = useMemo(() => {
    const set = new Set(markets.map((m) => m.category).filter(Boolean));
    return ["All", ...Array.from(set).sort()];
  }, [markets]);

  // initial markets load
  useEffect(() => {
    api
      .markets("active")
      .then((list) => {
        setMarkets(list);
        if (list.length) setSelectedId((prev) => prev ?? list[0].id);
      })
      .catch(() => setToast("Could not load markets."));
  }, []);

  // load per-market user data (REST) when selection changes
  const refreshMarketData = useCallback(async () => {
    if (!selectedId) return;
    try {
      const [pos, ord] = await Promise.all([
        api.positionsForMarket(selectedId),
        api.myOrders(selectedId),
      ]);
      setPositions(pos);
      setOrders(ord);
    } catch {
      /* non-fatal */
    }
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    // seed book over REST as a fallback; the socket join also pushes a snapshot.
    api.orderBook(selectedId).then(setBook).catch(() => setBook(EMPTY_BOOK));
    refreshMarketData();
  }, [selectedId, refreshMarketData]);

  // --- socket lifecycle: join room, subscribe, re-join on reconnect ---
  const joinedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!socket || !selectedId) return;

    const join = () => socket.emit("join-Market", { marketId: selectedId });

    const onBook = (payload: OrderBookUpdate) => {
      if (payload.marketId === selectedId) setBook(payload.orderBook);
    };
    const onTrade = () => {
      // a trade changes my positions/orders & last price — refetch the market list entry too
      refreshMarketData();
      api
        .market(selectedId)
        .then((m) =>
          setMarkets((prev) => prev.map((x) => (x.id === m.id ? m : x))),
        )
        .catch(() => {});
    };
    const onOrderUpdate = () => refreshMarketData();

    socket.on("orderBook-update", onBook);
    socket.on("trade", onTrade);
    socket.on("order-update", onOrderUpdate);
    socket.on("connect", join); // re-join after reconnect

    join();
    joinedRef.current = selectedId;

    return () => {
      socket.emit("leave-Market", { marketId: selectedId });
      socket.off("orderBook-update", onBook);
      socket.off("trade", onTrade);
      socket.off("order-update", onOrderUpdate);
      socket.off("connect", join);
      joinedRef.current = null;
    };
  }, [socket, selectedId, refreshMarketData]);

  // auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  async function closePosition(pos: Position) {
    if (!selectedId) return;
    const qty = num(pos.quantity);
    if (qty === 0) return;
    const ref = num(selectedMarket?.lastTradePrice) || num(pos.averageEntryPrice);
    const price = Math.min(99, Math.max(1, Math.round(ref)));
    try {
      await api.placeOrder({
        marketId: selectedId,
        side: qty > 0 ? "SELL" : "BUY",
        contractType: pos.contractType,
        price,
        quantity: Math.abs(qty),
      });
      setToast("Close order submitted.");
      refreshMarketData();
    } catch {
      setToast("Could not close position.");
    }
  }

  const sideBook = book[contract] ?? { bids: [], asks: [] };

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <TopNav connected={connected} />

      <div className="flex h-full flex-1 pt-14">
        <Sidebar
          markets={markets}
          categories={categories}
          selectedCategory={category}
          onSelectCategory={setCategory}
          selectedMarketId={selectedId}
          onSelectMarket={setSelectedId}
          onDeposit={() => setWalletModal("deposit")}
          onWithdraw={() => setWalletModal("withdraw")}
        />

        <main className="no-scrollbar flex flex-1 flex-col gap-4 overflow-y-auto p-4 lg:ml-[280px] lg:flex-row">
          {!selectedMarket ? (
            <div className="flex flex-1 items-center justify-center text-on-surface-variant">
              {markets.length === 0
                ? "No active markets available."
                : "Select a market to start trading."}
            </div>
          ) : (
            <>
              <div className="flex flex-1 flex-col gap-4">
                <MarketHeader market={selectedMarket} />
                <OrderBook
                  book={sideBook}
                  contract={contract}
                  onContractChange={setContract}
                  onPickPrice={setPresetPrice}
                />
                <RecentTrades socket={socket} marketId={selectedMarket.id} />
              </div>

              <div className="flex w-full flex-shrink-0 flex-col gap-4 lg:w-[360px]">
                <OrderForm
                  marketId={selectedMarket.id}
                  contract={contract}
                  onContractChange={setContract}
                  presetPrice={presetPrice}
                  onPlaced={refreshMarketData}
                />
                <PositionsPanel
                  positions={positions}
                  currentPrice={selectedMarket.lastTradePrice}
                  onClose={closePosition}
                />
                <OrdersPanel orders={orders} onChanged={refreshMarketData} />
              </div>
            </>
          )}
        </main>
      </div>

      {walletModal && (
        <DepositModal mode={walletModal} onClose={() => setWalletModal(null)} />
      )}

      {toast && (
        <div className="glass-modal fixed bottom-6 right-6 z-[100] rounded-lg px-4 py-3 text-sm text-on-surface">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function TradePage() {
  return (
    <RequireAuth>
      <TradeInner />
    </RequireAuth>
  );
}
