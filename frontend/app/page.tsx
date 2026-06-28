"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function Home() {
  const { token, ready } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    router.replace(token ? "/trade" : "/login");
  }, [ready, token, router]);

  return (
    <div className="flex min-h-screen items-center justify-center text-on-surface-variant">
      <span className="material-symbols-outlined animate-spin text-primary">
        progress_activity
      </span>
    </div>
  );
}
