// Thin typed REST wrapper around the NestJS API.
// Base + token are read at call time; token lives in localStorage (see AuthContext).

import type {
  AuthResponse,
  Market,
  Order,
  OrderBookLevel,
  PlaceOrderDto,
  PlaceOrderResult,
  Position,
  Settlement,
  Trade,
  Transaction,
  Wallet,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

export const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:3001";

const TOKEN_KEY = "velocity.token";
const USER_KEY = "velocity.user";

export const tokenStore = {
  get: (): string | null =>
    typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
  USER_KEY,
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(
  path: string,
  opts: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const { method = "GET", body, auth = true } = opts;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const token = tokenStore.get();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Network error — is the backend running?", 0);
  }

  // Token expired/invalid (JWT TTL is 2h). Drop the dead token and bounce to
  // login once, so the UI never silently goes blank on every subsequent call.
  if (res.status === 401 && auth) {
    tokenStore.clear();
    if (
      typeof window !== "undefined" &&
      !window.location.pathname.startsWith("/login")
    ) {
      window.location.assign("/login");
    }
    throw new ApiError("Session expired. Please sign in again.", 401);
  }

  if (!res.ok) {
    // NestJS error shape: { statusCode, message, error }. message may be string | string[].
    let message = res.statusText || "Request failed";
    try {
      const data = await res.json();
      if (data?.message)
        message = Array.isArray(data.message)
          ? data.message.join(", ")
          : String(data.message);
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(message, res.status);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  // ---- Auth ----
  register: (b: { email: string; password: string; username: string }) =>
    apiFetch<AuthResponse>("/auth/register", { method: "POST", body: b, auth: false }),
  login: (b: { email: string; password: string }) =>
    apiFetch<AuthResponse>("/auth/login", { method: "POST", body: b, auth: false }),
  profile: () => apiFetch<import("./types").User>("/auth/profile"),

  // ---- Wallet ----
  getWallet: () => apiFetch<Wallet>("/wallet"),
  deposit: (amount: number) =>
    apiFetch<Wallet>("/wallet/deposit", { method: "POST", body: { amount } }),
  withdraw: (amount: number) =>
    apiFetch<Wallet>("/wallet/withdraw", { method: "POST", body: { amount } }),
  transactions: () => apiFetch<Transaction[]>("/wallet/transactions"),

  // ---- Markets ----
  markets: (status?: string) =>
    apiFetch<Market[]>(`/markets${status ? `?status=${status}` : ""}`, {
      auth: false,
    }),
  market: (id: string) => apiFetch<Market>(`/markets/${id}`, { auth: false }),
  // ---- Markets (admin) ----
  createMarket: (b: {
    title: string;
    description: string;
    category: string;
    expirationDate: string;
  }) => apiFetch<Market>("/markets", { method: "POST", body: b }),
  activateMarket: (id: string) =>
    apiFetch<Market>(`/markets/${id}/activate`, { method: "PATCH" }),
  resolveMarket: (id: string, winningOutcome: "YES" | "NO") =>
    apiFetch<Market>(`/markets/${id}/resolve`, {
      method: "PATCH",
      body: { winningOutcome },
    }),
  deleteMarket: (id: string) =>
    apiFetch<void>(`/markets/${id}`, { method: "DELETE" }),

  // ---- Orders ----
  placeOrder: (b: PlaceOrderDto) =>
    apiFetch<PlaceOrderResult>("/orders", { method: "POST", body: b }),
  myOrders: (marketId?: string) =>
    apiFetch<Order[]>(`/orders/my-orders${marketId ? `?marketId=${marketId}` : ""}`),
  orderBook: (marketId: string) =>
    apiFetch<import("./types").MarketOrderBook>(`/orders/orderbook/${marketId}`, {
      auth: false,
    }),
  cancelOrder: (id: string) =>
    apiFetch<Order>(`/orders/${id}`, { method: "DELETE" }),

  // ---- Positions ----
  positions: () => apiFetch<Position[]>("/positions"),
  positionsForMarket: (marketId: string) =>
    apiFetch<Position[]>(`/positions/market/${marketId}`),

  // ---- Trades ----
  marketTrades: (marketId: string, limit = 30) =>
    apiFetch<Trade[]>(`/trades/market/${marketId}?limit=${limit}`, { auth: false }),
  myTrades: (limit = 50) =>
    apiFetch<Trade[]>(`/trades/my-trades?limit=${limit}`),

  // ---- Settlements (read-only reference) ----
  settlements: () => apiFetch<Settlement[]>("/settlements"),
  settlementForMarket: (marketId: string) =>
    apiFetch<Settlement>(`/settlements/market/${marketId}`),
};

export type { OrderBookLevel };
