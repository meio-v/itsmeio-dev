"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  awardSquish, createEngine, decayTick, formatCount,
  FEVER_DURATION, STORAGE_KEY, TICK_INTERVAL,
} from "@/lib/squish-score";
import styles from "./magazine.module.css";

export function LocalCat() {
  const score = useRef(createEngine());
  const [count, setCount] = useState(0);
  const [hit, setHit] = useState(false);
  const release = useRef<ReturnType<typeof setTimeout>>(undefined);
  const decay = useRef<ReturnType<typeof setInterval>>(undefined);

  useEffect(() => {
    const engine = score.current;
    try {
      engine.totalSquishes = Number.parseInt(localStorage.getItem(STORAGE_KEY) ?? "", 10) || 0;
    } catch {
      engine.totalSquishes = 0;
    }
    setCount(engine.totalSquishes);
    return () => {
      clearInterval(decay.current);
      clearTimeout(release.current);
      if (engine.feverTimer) clearTimeout(engine.feverTimer);
    };
  }, []);

  function squish() {
    const engine = score.current;
    const wasFever = engine.feverMode;
    awardSquish(engine);
    if (!decay.current) {
      decay.current = setInterval(() => {
        decayTick(engine);
        if (!engine.iPoints) {
          clearInterval(decay.current);
          decay.current = undefined;
        }
      }, TICK_INTERVAL);
    }
    if (!wasFever && engine.feverMode) {
      engine.feverTimer = setTimeout(() => {
        engine.feverMode = false;
        engine.iPoints = 0;
        engine.decayReduction = 0;
        engine.pushFired = false;
      }, FEVER_DURATION);
    }
    setCount(engine.totalSquishes);
    clearTimeout(release.current);
    setHit(true);
    release.current = setTimeout(() => setHit(false), 100);
    try {
      localStorage.setItem(STORAGE_KEY, String(engine.totalSquishes));
    } catch {
      return;
    }
  }

  return (
    <button className={styles.cat} type="button" onClick={squish} aria-labelledby="cat-action">
      <Image unoptimized src={hit ? "/cat_hit.png" : "/cat_idle.png"} width={88} height={108} alt="" />
      <span className={styles.catCopy}>
        <strong id="cat-action">Click the cat</strong>
        <span className={styles.taps} aria-live="polite">{formatCount(count)} {count === 1 ? "squish" : "squishes"}</span>
      </span>
    </button>
  );
}
