"use client";

import { useMemo, useSyncExternalStore } from "react";
import { io, type Socket } from "socket.io-client";
import { SOCKET_URL } from "./api";

let socket: Socket | null = null;

/** Lazily create a single shared socket authed with the given JWT (auto-connects). */
export function getSocket(token: string): Socket {
  if (socket && (socket.auth as { token?: string })?.token === token) {
    return socket;
  }
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ["websocket"],
    reconnection: true,
    reconnectionDelay: 1000,
  });
  return socket;
}

/** Tear down the shared socket (call on logout so the old token can't linger). */
export function disconnectSocket(): void {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}

/**
 * useSocket — exposes the shared socket (memoized per token) plus a live
 * `connected` flag. Connection state is read via useSyncExternalStore so we
 * never call setState inside an effect or touch refs during render.
 */
export function useSocket(token: string | null) {
  const s = useMemo(() => (token ? getSocket(token) : null), [token]);

  const connected = useSyncExternalStore(
    (onChange) => {
      if (!s) return () => {};
      s.on("connect", onChange);
      s.on("disconnect", onChange);
      return () => {
        s.off("connect", onChange);
        s.off("disconnect", onChange);
      };
    },
    () => s?.connected ?? false,
    () => false,
  );

  return { socket: s, connected };
}
