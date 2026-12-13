"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useTheme } from "./ThemeProvider";

function subscribeToHash(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

export function BackLink() {
  const { t, mode } = useTheme();
  const fromMall = useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash === "#from-mall",
    () => false,
  );
  return (
    <Link
      href={fromMall ? "/mall/magazine#devlog" : "/"}
      style={{
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: 2,
        color: mode === "light" ? t.mgsBorderAccent : t.mgsText,
        textDecoration: "none",
        display: "inline-block",
        marginBottom: 24,
        transition: "color 0.15s",
      }}
    >
      &larr; BACK TO DEVLOG
    </Link>
  );
}
