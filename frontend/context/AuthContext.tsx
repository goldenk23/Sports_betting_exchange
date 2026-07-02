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
import { disconnectSocket } from "@/lib/socket";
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

  // Hydrate from localStorage on mount, then validate the token against the
  // server. A stale/expired token gets caught here (api layer clears it and
  // redirects on 401) instead of letting every page silently fail later.
  useEffect(() => {
    const t = tokenStore.get();
    if (!t) {
      setReady(true);
      return;
    }
    setToken(t);
    const raw = localStorage.getItem(tokenStore.USER_KEY);
    if (raw) {
      try {
        setUser(JSON.parse(raw));
      } catch {
        /* ignore corrupt cache */
      }
    }
    // Confirm the token is still valid and refresh the cached user.
    api
      .profile()
      .then((u) => {
        setUser(u);
        localStorage.setItem(tokenStore.USER_KEY, JSON.stringify(u));
      })
      .catch(() => {
        /* 401 -> api layer already cleared token + redirected; other errors
           (e.g. backend down) keep the cached session optimistically. */
      })
      .finally(() => setReady(true));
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
    disconnectSocket(); // drop the socket so the old token can't linger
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
