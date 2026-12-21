"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatCount, STORAGE_KEY } from "@/lib/squish-score";
import styles from "../blog.module.css";

function readStored() {
  try {
    return Number.parseInt(localStorage.getItem(STORAGE_KEY) ?? "", 10) || 0;
  } catch {
    return 0;
  }
}

export function SquishTile() {
  const stored = useSyncExternalStore(() => () => undefined, readStored, () => null);
  const [added, setAdded] = useState(0);
  const [hit, setHit] = useState(false);
  const release = useRef<number | undefined>(undefined);
  // The stored total already includes this visit's taps once written; `added` only covers
  // browsers where storage is unavailable (readStored then stays 0).
  const count = stored === null ? null : Math.max(stored, added);

  useEffect(() => () => window.clearTimeout(release.current), []);

  function squish() {
    setAdded((value) => value + 1);
    setHit(true);
    window.clearTimeout(release.current);
    release.current = window.setTimeout(() => setHit(false), 110);
    try {
      localStorage.setItem(STORAGE_KEY, String(readStored() + 1));
    } catch {}
  }

  return (
    <button type="button" className={styles.cat} onClick={squish}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={hit ? "/cat_hit.png" : "/cat_idle.png"} width={28} height={hit ? 35 : 34} alt="" />
      <span>
        <span className={styles.catLabel}>Squish Cat</span>
        <small aria-live="polite">{count !== null && count > 0 ? `${formatCount(count)} ${count === 1 ? "squish" : "squishes"}` : ""}</small>
      </span>
    </button>
  );
}
