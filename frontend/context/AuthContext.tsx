"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { api, tokenStore } from "@/lib/api";
import type { User } from "@/lib/types";

type AuthState = {
  token: string | null;
  user: User | null;
  ready: boolean; // hydrated from localStorage yet?
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, username: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  // Hydrate from localStorage on mount.
  useEffect(() => {
    const t = tokenStore.get();
    if (t) {
      setToken(t);
      const raw = localStorage.getItem(tokenStore.USER_KEY);
      if (raw) {
        try {
          setUser(JSON.parse(raw));
        } catch {
          /* ignore corrupt cache */
        }
      }
    }
    setReady(true);
  }, []);

  const persist = useCallback((t: string, u: User) => {
    tokenStore.set(t);
    localStorage.setItem(tokenStore.USER_KEY, JSON.stringify(u));
    setToken(t);
    setUser(u);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { token: t, user: u } = await api.login({ email, password });
      persist(t, u);
      router.push("/trade");
    },
    [persist, router],
  );

  const register = useCallback(
    async (email: string, password: string, username: string) => {
      const { token: t, user: u } = await api.register({ email, password, username });
      persist(t, u);
      router.push("/trade");
    },
    [persist, router],
  );

  const logout = useCallback(() => {
    tokenStore.clear();
    setToken(null);
    setUser(null);
    router.push("/login");
  }, [router]);

  return (
    <AuthContext.Provider value={{ token, user, ready, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
