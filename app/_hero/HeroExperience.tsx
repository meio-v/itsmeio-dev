"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { menuItems, shots, type MenuItem, type Page } from "./heroShots";
import type { HeroRuntime } from "./HeroRuntime";
import { labelLayout, MENU_HEIGHT, MENU_WIDTH, prepareMenu } from "./menuPainter";
import styles from "./hero.module.css";

type Phase = "checking" | "arcade" | "dive" | "menu" | "burst";

const DIVED = "hero51:dived";
const labels: Record<MenuItem, string> = { work: "Work", devlog: "Devlog", games: "Games", ride: "Ride" };
// The dive leans in on the cabinet, then plunges through the glass (decision 54: dive B).
const timing = { zoom: 1100, flash: 950, settle: 700, reduced: 220 };
// Page bursts (decisions 55 and 60): the shot and the giant word arrive together, then the word holds
// in that shot and drops out five times at 12 Hz from settle + 20 ms (50 ms off, 33⅓ ms on), back on
// by settle + 403⅓, before the cut. Times from selection.
// Work: twin boosters 0–380, settle to 830, red lenses for 260, page at 1090.
// Devlog and Games: the 460 ms push in, settle to 910, page at 910.
const desktopBurst = { workSettle: 380, workLenses: 830, lens: 260, push: 460, otherSettle: 460, open: 910 };
// Phones: same flow, lighter effects. The dive runs at × 0.8; each page cut is ~1 s.
const LIGHT_PACE = 0.8;
// Phones: the word settles from 160; Work's lenses at 600 for 400; every page opens at 1000.
const lightBurst = { workSettle: 160, workLenses: 600, lens: 400, push: 0, otherSettle: 160, open: 1000 };

function isLight() {
  return window.matchMedia("(pointer: coarse)").matches || Math.min(window.innerWidth, window.innerHeight) < 600;
}

type Layout = { scale: number; x: number; y: number; portrait: boolean };

// The R2 menu block spans roughly x 80–790 and y 190–680 of the 1600×900 layer.
function fitMenu(width: number, height: number): Layout {
  if (width < height) {
    // Portrait: the labels form a column in the lower third, the rider stays above.
    const scale = Math.min((0.92 * width) / 710, (0.36 * height) / 490);
    return { scale, x: 0.04 * width - 80 * scale, y: height - 28 - 680 * scale, portrait: true };
  }
  const scale = Math.min(width / MENU_WIDTH, height / MENU_HEIGHT);
  return { scale, x: 0, y: (height - MENU_HEIGHT * scale) / 2, portrait: false };
}

function hasWebGL2() {
  try {
    const probe = document.createElement("canvas");
    const context = probe.getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!context;
  } catch {
    return false;
  }
}

function zoomFrames(opening: DOMRect): Keyframe[] {
  const scale = 1.15 * Math.max(innerWidth / opening.width, innerHeight / opening.height);
  const centreX = opening.left + opening.width / 2;
  const centreY = opening.top + opening.height / 2;
  const x = innerWidth / 2 - centreX;
  const y = innerHeight / 2 - centreY;
  return [
    { transformOrigin: `${centreX}px ${centreY}px`, transform: "translate3d(0, 0, 0) scale(1)", opacity: 1, easing: "cubic-bezier(.55,0,.8,.4)" },
    { transformOrigin: `${centreX}px ${centreY}px`, transform: `translate3d(${x}px, ${y}px, 0) scale(${scale})`, opacity: 1, offset: 0.85 },
    { transformOrigin: `${centreX}px ${centreY}px`, transform: `translate3d(${x}px, ${y}px, 0) scale(${scale * 1.1})`, opacity: 0 },
  ];
}

export function HeroExperience() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("checking");
  const [focused, setFocused] = useState<MenuItem>("work");
  const [burst, setBurst] = useState<{ item: Page; cut: 1 | 2; settle: number } | null>(null);
  const [flash, setFlash] = useState(false);
  const [ready, setReady] = useState(false);
  const [layout, setLayout] = useState<Layout>({ scale: 1, x: 0, y: 0, portrait: false });
  const scale = layout.scale;
  const phaseRef = useRef<Phase>("checking");
  const focusedRef = useRef<MenuItem>("work");
  const reduced = useRef(false);
  const light = useRef(false);
  const runtime = useRef<HeroRuntime | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const menuCanvas = useRef<HTMLCanvasElement>(null);
  const cabinet = useRef<HTMLDivElement>(null);
  const aperture = useRef<HTMLSpanElement>(null);
  const buttons = useRef<Record<MenuItem, HTMLButtonElement | null>>({ work: null, devlog: null, games: null, ride: null });
  const paint = useRef<((ctx: CanvasRenderingContext2D, item: MenuItem | null) => void) | null>(null);
  const timers = useRef<number[]>([]);
  const zoom = useRef<Animation | null>(null);
  const navigated = useRef(false);

  const enter = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearTimers = () => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
  };
  const later = (ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, ms));
  };

  // Only a browser that can't run WebGL 2 goes straight to the blog.
  useLayoutEffect(() => {
    if (!hasWebGL2()) {
      router.replace("/blog");
      return;
    }
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    light.current = isLight();
    let dived = false;
    try {
      // `?replay` plays the arcade and the dive again on every load.
      if (new URLSearchParams(window.location.search).has("replay")) sessionStorage.removeItem(DIVED);
      dived = sessionStorage.getItem(DIVED) === "1";
    } catch {}
    enter(dived ? "menu" : "arcade");
  }, [enter, router]);

  useEffect(() => {
    for (const page of ["/work", "/devlog", "/games", "/blog"]) router.prefetch(page);
  }, [router]);

  // Menu layer scale: the R2 layout is authored at 1600×900.
  useLayoutEffect(() => {
    const fit = () => setLayout(fitMenu(window.innerWidth, window.innerHeight));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const started = phase !== "checking";

  // 3D runtime, created once.
  useEffect(() => {
    if (!started || !canvas.current) return;
    let cancelled = false;
    void import("./HeroRuntime")
      .then(({ HeroRuntime }) => HeroRuntime.create(canvas.current!))
      .then((created) => {
        if (cancelled) return created.dispose();
        runtime.current = created;
        created.setReducedMotion(reduced.current);
        created.light = light.current;
        if (phaseRef.current === "arcade") {
          created.screenRect = () => aperture.current?.getBoundingClientRect() ?? null;
          created.goTo(shots.arcade, 0, null);
        } else {
          created.focus(focusedRef.current, 0);
        }
        created.start();
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) router.replace("/blog");
      });
    return () => {
      cancelled = true;
    };
  }, [started, router]);

  useEffect(
    () => () => {
      clearTimers();
      runtime.current?.dispose();
      runtime.current = null;
    },
    [],
  );

  // Paint the pixel menu once the font and coin are ready.
  useEffect(() => {
    if (!started) return;
    let cancelled = false;
    void prepareMenu().then((painter) => {
      if (cancelled) return;
      paint.current = painter;
      const ctx = menuCanvas.current?.getContext("2d");
      if (ctx) painter(ctx, focusedRef.current);
    });
    return () => {
      cancelled = true;
    };
  }, [started]);

  const repaint = (item: MenuItem) => {
    const ctx = menuCanvas.current?.getContext("2d");
    if (ctx && paint.current) paint.current(ctx, item);
  };

  const focusItem = useCallback((item: MenuItem) => {
    if (phaseRef.current === "burst") return;
    focusedRef.current = item;
    setFocused(item);
    repaint(item);
    if (phaseRef.current === "menu") runtime.current?.focus(item, reduced.current ? 0 : 120);
  }, []);

  const finishDive = useCallback(() => {
    if (phaseRef.current !== "dive") return;
    clearTimers();
    zoom.current?.cancel();
    zoom.current = null;
    setFlash(false);
    if (runtime.current) {
      runtime.current.screenRect = null;
      runtime.current.focus(focusedRef.current, 0);
    }
    enter("menu");
  }, [enter]);

  const dive = useCallback(() => {
    if (phaseRef.current !== "arcade") return;
    try {
      sessionStorage.setItem(DIVED, "1");
    } catch {}
    enter("dive");
    buttons.current[focusedRef.current]?.focus({ preventScroll: true });
    const scene = runtime.current;
    if (reduced.current) {
      zoom.current = cabinet.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: timing.reduced, fill: "forwards" }) ?? null;
      if (scene) {
        scene.screenRect = null;
        scene.focus(focusedRef.current, 0);
      }
      later(timing.reduced, () => {
        zoom.current = null;
        enter("menu");
      });
      return;
    }
    const pace = light.current ? LIGHT_PACE : 1;
    const zoomMs = timing.zoom * pace;
    const opening = aperture.current?.getBoundingClientRect();
    if (opening) zoom.current = cabinet.current?.animate(zoomFrames(opening), { duration: zoomMs, fill: "forwards" }) ?? null;
    scene?.goTo(shots.inside, zoomMs, null);
    later(timing.flash * pace, () => setFlash(true));
    later(zoomMs, () => {
      if (runtime.current) {
        runtime.current.screenRect = null;
        runtime.current.goTo(shots[focusedRef.current], timing.settle * pace, focusedRef.current);
      }
    });
    later(timing.flash * pace + 260, () => setFlash(false));
    later(zoomMs + timing.settle * pace, () => {
      zoom.current = null;
      enter("menu");
    });
  }, [enter]);

  const go = useCallback(
    (page: Page) => {
      if (navigated.current) return;
      navigated.current = true;
      clearTimers();
      router.push(`/${page}`);
    },
    [router],
  );

  const activate = useCallback(
    (item: MenuItem) => {
      if (phaseRef.current === "dive") finishDive();
      if (phaseRef.current === "burst" || item === "ride") return;
      const page = item;
      focusItem(page);
      enter("burst");
      if (reduced.current) {
        setBurst({ item: page, cut: 2, settle: 0 });
        later(timing.reduced, () => go(page));
        return;
      }
      const scene = runtime.current;
      const pace = light.current ? lightBurst : desktopBurst;
      if (page === "work") {
        // Booster cut, then the red-lens cut into the blog masthead.
        setBurst({ item: page, cut: 1, settle: pace.workSettle });
        if (scene) scene.goTo(scene.boosterShot, 0, null);
        later(pace.workLenses, () => setBurst({ item: page, cut: 2, settle: 0 }));
        later(pace.workLenses + pace.lens, () => go(page));
      } else {
        // Placeholder: a push in on desktop, a single held cut on phones.
        setBurst({ item: page, cut: 1, settle: pace.otherSettle });
        const shot = shots[page];
        scene?.goTo({ ...shot, fov: shot.fov * 0.55 }, pace.push, null);
        later(pace.open, () => go(page));
      }
    },
    [enter, finishDive, focusItem, go],
  );

  // Any input skips the dive or the burst, and keeps its own action.
  useEffect(() => {
    if (phase !== "dive" && phase !== "burst") return;
    const skip = () => {
      if (phaseRef.current === "dive") finishDive();
      else if (phaseRef.current === "burst" && burst) go(burst.item);
    };
    const options = { capture: true } as const;
    window.addEventListener("keydown", skip, options);
    window.addEventListener("pointerdown", skip, options);
    window.addEventListener("wheel", skip, options);
    return () => {
      window.removeEventListener("keydown", skip, options);
      window.removeEventListener("pointerdown", skip, options);
      window.removeEventListener("wheel", skip, options);
    };
  }, [phase, burst, finishDive, go]);

  // Arcade: Enter, Space, click or tap dives.
  useEffect(() => {
    if (phase !== "arcade") return;
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.target instanceof HTMLAnchorElement) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        dive();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [phase, dive]);

  useEffect(() => {
    if (phase === "menu" && document.activeElement === document.body) {
      buttons.current[focusedRef.current]?.focus({ preventScroll: true });
    }
  }, [phase]);

  // A click that skips the dive can leave focus on the page itself. The keys still drive the menu.
  useEffect(() => {
    if (phase !== "menu") return;
    const key = (event: globalThis.KeyboardEvent) => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (step) {
        event.preventDefault();
        const next = menuItems[(menuItems.indexOf(focusedRef.current) + step + menuItems.length) % menuItems.length];
        buttons.current[next]?.focus({ preventScroll: true });
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        buttons.current[focusedRef.current]?.focus({ preventScroll: true });
        activate(focusedRef.current);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [phase, activate]);

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = menuItems[(menuItems.indexOf(focusedRef.current) + step + menuItems.length) % menuItems.length];
    buttons.current[next]?.focus({ preventScroll: true });
  }

  const menuLive = phase === "dive" || phase === "menu" || phase === "burst";

  return (
    <main
      className={styles.hero}
      data-hero-phase={phase}
      data-portrait={layout.portrait || undefined}
      data-hero-ready={ready || undefined}
      onClick={(event) => {
        if (phase === "arcade" && !(event.target as HTMLElement).closest("a")) dive();
      }}
    >
      <canvas ref={canvas} className={styles.scene} aria-hidden="true" />

      {(phase === "arcade" || phase === "dive") && (
        <div className={styles.cabinet} ref={cabinet}>
          <div className={styles.cabinetFrame}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.cabinetArt} src="/mall/cabinet/cabinet-c.png" alt="" width={1024} height={1557} draggable={false} />
            <span className={styles.marquee} aria-hidden="true">RIDE WITH ME</span>
            <span className={styles.aperture} ref={aperture} aria-hidden="true">
              {!ready && <span className={styles.loading}>LOADING…</span>}
            </span>
            {phase === "arcade" && (
              <button type="button" className={styles.insertCoin} aria-label="Insert coin: enter the arcade">
                <span className={styles.coinSprite} aria-hidden="true" />
                <span className={styles.insertSprite} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      <div
        className={styles.menu}
        data-live={menuLive || undefined}
        data-portrait={layout.portrait || undefined}
        style={{ transform: `translate(${layout.x}px, ${layout.y}px) scale(${scale})` }}
        onKeyDown={onMenuKey}
        role="menu"
        aria-label="Ride With Me"
        aria-hidden={!menuLive}
      >
        <canvas ref={menuCanvas} width={MENU_WIDTH} height={MENU_HEIGHT} className={styles.menuArt} aria-hidden="true" />
        {/* Remounts on each focus so the coin does its arrival half-spin. */}
        <span
          key={focused}
          className={styles.menuCoin}
          aria-hidden="true"
          style={{ left: labelLayout.coin.x, top: labelLayout.ys[menuItems.indexOf(focused)] - 4, width: labelLayout.coin.size, height: labelLayout.coin.size }}
        />
        {menuItems.map((item, i) => (
          <button
            key={item}
            ref={(node) => {
              buttons.current[item] = node;
            }}
            type="button"
            role="menuitem"
            tabIndex={menuLive ? 0 : -1}
            className={styles.menuItem}
            data-item={item}
            data-focused={focused === item || undefined}
            aria-disabled={item === "ride" || undefined}
            aria-label={item === "ride" ? "Ride, coming soon" : labels[item]}
            style={{
              left: labelLayout.x - 120,
              top: labelLayout.ys[i] - 30,
              width: (item === "ride" ? labelLayout.soon.x + labelLayout.soon.width - labelLayout.x : labelLayout.widths[i]) + 160,
              height: labelLayout.height + 60,
            }}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") buttons.current[item]?.focus({ preventScroll: true });
            }}
            onFocus={() => focusItem(item)}
            onClick={() => activate(item)}
          />
        ))}
      </div>

      <a className={styles.bypass} href="/blog" style={{ fontSize: Math.max(15, 26 * scale) }}>
        just read the blog →
      </a>

      {flash && <div className={styles.phosphor} aria-hidden="true" />}

      {burst && (
        <div className={styles.burst} data-item={burst.item} data-cut={burst.cut} aria-hidden="true">
          {burst.cut === 1 && (
            <>
              <span className={styles.burstBand} />
              {/* The whole word, mint edge and shadows included, wipes on in place, then drops out five times in the settle. */}
              <span className={styles.burstWord} style={{ "--settle": `${burst.settle}ms` } as CSSProperties}>
                {labels[burst.item].toUpperCase()}
              </span>
            </>
          )}
          {burst.cut === 2 && burst.item === "work" && (
            <span className={styles.lens}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/goggles.png" alt="" draggable={false} />
            </span>
          )}
        </div>
      )}
      <p className={styles.visuallyHidden} aria-live="polite">
        {phase === "menu" ? `${labels[focused]}${focused === "ride" ? ", coming soon" : ""}` : ""}
      </p>
    </main>
  );
}
