"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import RequireAuth from "@/components/RequireAuth";
import TopNav from "@/components/TopNav";
import { api, ApiError } from "@/lib/api";
import { useSocket } from "@/lib/socket";
import { useAuth } from "@/context/AuthContext";
import { ts } from "@/lib/format";
import type { Market, MarketStatus } from "@/lib/types";

const STATUS_CHIP: Record<MarketStatus, string> = {
  draft: "bg-surface-high text-on-surface-variant",
  active: "bg-emerald/15 text-emerald",
  suspended: "bg-amber/15 text-amber",
  resolved: "bg-primary/15 text-primary",
};

// ponytail: the backend has no role flag, so "admin" here is just any logged-in
// user. Gating is login-only. Upgrade path: add a role claim to the JWT and
// check it in RequireAuth / a dedicated guard.
function AdminInner() {
  const { token, user, ready } = useAuth();
  const { connected } = useSocket(token);
  const router = useRouter();

  // Backend enforces admin on the endpoints; this is the matching UI gate so a
  // non-admin can't even open the page (the API would 403 anyway).
  useEffect(() => {
    if (ready && user && user.role !== "admin") router.replace("/trade");
  }, [ready, user, router]);

  const [markets, setMarkets] = useState<Market[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  // create form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [expiration, setExpiration] = useState("");

  const load = useCallback(async () => {
    try {
      setMarkets(await api.markets()); // no filter -> all statuses incl. drafts
    } catch {
      setMarkets([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function flash(ok: boolean, text: string) {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3500);
  }

  async function createMarket(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !category.trim() || !expiration) {
      flash(false, "All fields are required.");
      return;
    }
    const iso = new Date(expiration).toISOString();
    if (new Date(iso).getTime() <= Date.now()) {
      flash(false, "Expiration must be in the future.");
      return;
    }
    setBusy("create");
    try {
      await api.createMarket({
        title: title.trim(),
        description: description.trim(),
        category: category.trim(),
        expirationDate: iso,
      });
      setTitle("");
      setDescription("");
      setCategory("");
      setExpiration("");
      flash(true, "Market created as draft.");
      await load();
    } catch (err) {
      flash(false, err instanceof ApiError ? err.message : "Create failed.");
    } finally {
      setBusy(null);
    }
  }

  async function run(
    id: string,
    label: string,
    fn: () => Promise<unknown>,
  ) {
    setBusy(id + label);
    try {
      await fn();
      flash(true, `${label} succeeded.`);
      await load();
    } catch (err) {
      flash(false, err instanceof ApiError ? err.message : `${label} failed.`);
    } finally {
      setBusy(null);
    }
  }

  if (user && user.role !== "admin") {
    return (
      <div className="min-h-screen pt-14">
        <TopNav connected={connected} />
        <main className="mx-auto max-w-5xl px-4 py-8">
          <p className="text-sm text-on-surface-variant">
            Admin access required. Redirecting…
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-14">
      <TopNav connected={connected} />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="headline-md mb-6 text-on-surface">Admin — Markets</h1>

        {/* Create market */}
        <section className="glass-panel mb-8 rounded-xl p-6">
          <h2 className="label-xs mb-4 text-on-surface-variant">Create Market</h2>
          <form onSubmit={createMarket} className="flex flex-col gap-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title — e.g. Will India win the T20 World Cup?"
              className={inputCls}
            />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description / resolution criteria"
              rows={2}
              className={`${inputCls} resize-none`}
            />
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Category — e.g. Cricket"
                className={`${inputCls} flex-1`}
              />
              <input
                type="datetime-local"
                value={expiration}
                onChange={(e) => setExpiration(e.target.value)}
                className={`${inputCls} flex-1`}
              />
            </div>
            <button
              type="submit"
              disabled={busy === "create"}
              className="mt-1 self-start rounded-lg bg-primary px-5 py-2.5 font-semibold text-[#002113] transition-all hover:bg-primary-fixed disabled:opacity-60"
            >
              {busy === "create" ? "Creating…" : "Create Market"}
            </button>
          </form>
        </section>

        {/* Markets list */}
        <section className="glass-panel rounded-xl p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="label-xs text-on-surface-variant">
              All Markets ({markets.length})
            </h2>
            <button
              onClick={load}
              className="label-xs-n text-primary hover:underline"
            >
              Refresh
            </button>
          </div>

          {markets.length === 0 ? (
            <p className="py-6 text-center text-sm text-on-surface-variant">
              No markets yet. Create one above.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {markets.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col gap-3 rounded-lg border border-outline-variant/10 bg-surface-container/30 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="mb-1 flex items-center gap-2">
                      <span
                        className={`label-xs rounded-full px-2 py-0.5 capitalize ${STATUS_CHIP[m.status]}`}
                      >
                        {m.status}
                      </span>
                      <span className="label-xs text-on-surface-variant">
                        {m.category}
                      </span>
                      {m.status === "resolved" && (
                        <span className="label-xs text-on-surface-variant">
                          · {m.isResolved ? "YES" : "NO"} won
                        </span>
                      )}
                    </div>
                    <div className="truncate text-sm text-on-surface">{m.title}</div>
                    <div className="label-xs-n text-on-surface-variant">
                      Expires {ts(m.expirationDate)}
                    </div>
                  </div>

                  <div className="flex flex-shrink-0 flex-wrap gap-2">
                    {m.status === "draft" && (
                      <>
                        <button
                          onClick={() =>
                            run(m.id, "Activate", () => api.activateMarket(m.id))
                          }
                          disabled={busy === m.id + "Activate"}
                          className="rounded border border-emerald/40 px-3 py-1.5 label-xs text-emerald transition-colors hover:bg-emerald/10 disabled:opacity-50"
                        >
                          Activate
                        </button>
                        <button
                          onClick={() =>
                            run(m.id, "Delete", () => api.deleteMarket(m.id))
                          }
                          disabled={busy === m.id + "Delete"}
                          className="rounded border border-rose/40 px-3 py-1.5 label-xs text-rose transition-colors hover:bg-rose/10 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </>
                    )}
                    {m.status === "active" && (
                      <>
                        <button
                          onClick={() =>
                            run(m.id, "Resolve YES", () =>
                              api.resolveMarket(m.id, "YES"),
                            )
                          }
                          disabled={busy === m.id + "Resolve YES"}
                          className="rounded bg-emerald px-3 py-1.5 label-xs font-bold text-[#0e0e10] transition-all hover:brightness-110 disabled:opacity-50"
                        >
                          Resolve YES
                        </button>
                        <button
                          onClick={() =>
                            run(m.id, "Resolve NO", () =>
                              api.resolveMarket(m.id, "NO"),
                            )
                          }
                          disabled={busy === m.id + "Resolve NO"}
                          className="rounded bg-rose px-3 py-1.5 label-xs font-bold text-white transition-all hover:brightness-110 disabled:opacity-50"
                        >
                          Resolve NO
                        </button>
                      </>
                    )}
                    {m.status === "resolved" && (
                      <span className="label-xs-n text-on-surface-variant">
                        Settled
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {toast && (
        <div
          className={`glass-modal fixed bottom-6 right-6 z-[100] rounded-lg border px-4 py-3 text-sm ${
            toast.ok
              ? "border-primary/40 text-primary"
              : "border-error/40 text-error"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

const inputCls =
  "rounded-lg border border-outline/30 bg-surface-low/50 px-3 py-2 text-sm text-on-surface outline-none transition-all focus:border-primary focus:ring-1 focus:ring-primary";

export default function AdminPage() {
  return (
    <RequireAuth>
      <AdminInner />
    </RequireAuth>
  );
}
