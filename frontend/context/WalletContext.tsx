"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { api } from "@/lib/api";
import type { Wallet } from "@/lib/types";
import { useAuth } from "./AuthContext";

type WalletState = {
  wallet: Wallet | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setWallet: (w: Wallet) => void;
};

const WalletContext = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setWallet(await api.getWallet());
    } catch {
      /* surfaced elsewhere; nav just shows nothing */
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) refresh();
    else setWallet(null);
  }, [token, refresh]);

  return (
    <WalletContext.Provider value={{ wallet, loading, refresh, setWallet }}>
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used within WalletProvider");
  return ctx;
}
