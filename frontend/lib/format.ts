// Formatting + coercion helpers. Postgres `numeric` can arrive as strings, so
// every numeric read goes through num() before math.

export const num = (x: unknown): number => {
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
};

const inrFmt = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ₹54,500.00 (Indian grouping). Accepts strings or numbers. */
export const inr = (x: unknown): string => inrFmt.format(num(x));

/** Signed currency, e.g. +₹1,240.50 / -₹250.00 */
export const inrSigned = (x: unknown): string => {
  const n = num(x);
  const s = inr(Math.abs(n));
  return n > 0 ? `+${s}` : n < 0 ? `-${s}` : s;
};

/** Integer percent for a 0–100 price. */
export const pct = (price: unknown): string => `${Math.round(num(price))}%`;

/**
 * Live HH:MM:SS countdown to an ISO date. Returns "00:00:00" once elapsed.
 * Caller is responsible for ticking (e.g. a 1s interval) to re-render.
 */
export const countdown = (iso: string | null | undefined): string => {
  if (!iso) return "--:--:--";
  const ms = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "00:00:00";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
};

/** "Today, 10:45 AM" / "Oct 24, 09:15 AM" style timestamp. */
export const ts = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const time = d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const isYest = d.toDateString() === yest.toDateString();
  if (sameDay) return `Today, ${time}`;
  if (isYest) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString("en-IN", { month: "short", day: "numeric" })}, ${time}`;
};

/** Material Symbol name for a sport/market category. */
export const categoryIcon = (category: string): string => {
  const c = (category || "").toLowerCase();
  if (c.includes("cricket")) return "sports_cricket";
  if (c.includes("football") || c.includes("soccer")) return "sports_soccer";
  if (c.includes("basket")) return "sports_basketball";
  if (c.includes("tennis")) return "sports_tennis";
  if (c.includes("crypto")) return "currency_bitcoin";
  if (c.includes("politic") || c.includes("election")) return "public";
  return "trending_up";
};
