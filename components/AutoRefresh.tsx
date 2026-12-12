"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-fetches a server page every few seconds, for lists that change while staff watch them. */
export function AutoRefresh({ seconds = 10 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
