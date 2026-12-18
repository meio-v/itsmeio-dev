"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { menuItems, shots, type MenuItem, type Page } from "./heroShots";
import type { HeroRuntime } from "./HeroRuntime";
import { labelLayout, MENU_HEIGHT, MENU_WIDTH, prepareMenu } from "./menuPainter";
import styles from "./hero.module.css";

type Phase = "checking" | "arcade" | "dive" | "menu" | "burst";

const DIVED = "hero51:dived";
const labels: Record<MenuItem, string> = { work: "Work", devlog: "Devlog", games: "Games", ride: "Ride" };
const timing = { zoom: 650, flash: 520, settle: 450, burst: 380, lens: 260, placeholder: 460, reduced: 220 };
// Phones: same flow, lighter effects, and each page burst is a ~1 s cut.
const lightTiming = { burst: 600, lens: 400, placeholder: 1000 };

// Dive pacing review: `?dive=a|b|c` picks a take. No flag is take A, the live site.
type Take = "a" | "b" | "c";
type DivePace = { push: number; zoom: number; flash: number; settle: number };
const takes: Record<Take, DivePace> = {
  a: { push: 0, zoom: timing.zoom, flash: timing.flash, settle: timing.settle },
  b: { push: 0, zoom: 1100, flash: 950, settle: 700 },
  c: { push: 400, zoom: 1300, flash: 1150, settle: 900 },
};
const PUSH_SCALE = 1.12;

function divePace(take: Take, light: boolean): DivePace {
  const pace = takes[take];
  if (take === "a" || !light) return pace;
  return { push: pace.push * 0.8, zoom: pace.zoom * 0.8, flash: pace.flash * 0.8, settle: pace.settle * 0.8 };
}

// Title card before a page burst (`&burst=b|c`); take A has none.
const cards: Record<Take, number> = { a: 0, b: 450, c: 750 };

type Compare = { dive: Take; burst: Take; coin: boolean; depth: boolean; any: boolean };
const asTake = (flag: string | null): Take | null => (flag === "a" || flag === "b" || flag === "c" ? flag : null);

function readCompare(): Compare {
  const params = new URLSearchParams(window.location.search);
  const dive = asTake(params.get("dive"));
  const burst = asTake(params.get("burst"));
  const coin = params.get("coin");
  const cabinet = params.get("cabinet");
  return {
    dive: dive ?? "a",
    burst: burst ?? "a",
    coin: coin === "spin",
    depth: cabinet === "depth",
    any: dive !== null || burst !== null || coin !== null || cabinet !== null || params.has("replay"),
  };
}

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

function pushFrames(opening: DOMRect): Keyframe[] {
  const origin = `${opening.left + opening.width / 2}px ${opening.top + opening.height / 2}px`;
  return [
    { transformOrigin: origin, transform: "translate3d(0, 0, 0) scale(1)" },
    { transformOrigin: origin, transform: `translate3d(0, 0, 0) scale(${PUSH_SCALE})` },
  ];
}

function zoomFrames(opening: DOMRect, from = 1): Keyframe[] {
  const scale = 1.15 * Math.max(innerWidth / opening.width, innerHeight / opening.height);
  const centreX = opening.left + opening.width / 2;
  const centreY = opening.top + opening.height / 2;
  const x = innerWidth / 2 - centreX;
  const y = innerHeight / 2 - centreY;
  return [
    { transformOrigin: `${centreX}px ${centreY}px`, transform: `translate3d(0, 0, 0) scale(${from})`, opacity: 1, easing: "cubic-bezier(.55,0,.8,.4)" },
    { transformOrigin: `${centreX}px ${centreY}px`, transform: `translate3d(${x}px, ${y}px, 0) scale(${scale})`, opacity: 1, offset: 0.85 },
    { transformOrigin: `${centreX}px ${centreY}px`, transform: `translate3d(${x}px, ${y}px, 0) scale(${scale * 1.1})`, opacity: 0 },
  ];
}

export function HeroExperience() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("checking");
  const [focused, setFocused] = useState<MenuItem>("work");
  const [burst, setBurst] = useState<{ item: Page; cut: 0 | 1 | 2 } | null>(null);
  const [flash, setFlash] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [ready, setReady] = useState(false);
  const [layout, setLayout] = useState<Layout>({ scale: 1, x: 0, y: 0, portrait: false });
  const scale = layout.scale;
  const phaseRef = useRef<Phase>("checking");
  const focusedRef = useRef<MenuItem>("work");
  const reduced = useRef(false);
  const light = useRef(false);
  const compare = useRef<Compare>({ dive: "a", burst: "a", coin: false, depth: false, any: false });
  const [look, setLook] = useState({ coin: false, depth: false });
  const runtime = useRef<HeroRuntime | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const menuCanvas = useRef<HTMLCanvasElement>(null);
  const cabinet = useRef<HTMLDivElement>(null);
  const aperture = useRef<HTMLSpanElement>(null);
  const buttons = useRef<Record<MenuItem, HTMLButtonElement | null>>({ work: null, devlog: null, games: null, ride: null });
  const paint = useRef<((ctx: CanvasRenderingContext2D, item: MenuItem | null, withCoin?: boolean) => void) | null>(null);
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
    compare.current = readCompare();
    setLook({ coin: compare.current.coin, depth: compare.current.depth });
    let dived = false;
    try {
      // Review links replay the arcade and the dive on every load.
      if (compare.current.any) sessionStorage.removeItem(DIVED);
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
    const coin = new Image();
    coin.src = "/mall/cabinet/controls.png";
    void prepareMenu(coin).then((painter) => {
      if (cancelled) return;
      paint.current = painter;
      const ctx = menuCanvas.current?.getContext("2d");
      if (ctx) painter(ctx, focusedRef.current, !compare.current.coin);
    });
    return () => {
      cancelled = true;
    };
  }, [started]);

  const repaint = (item: MenuItem) => {
    const ctx = menuCanvas.current?.getContext("2d");
    if (ctx && paint.current) paint.current(ctx, item, !compare.current.coin);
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
    setPushing(false);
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
    const pace = divePace(compare.current.dive, light.current);
    const opening = aperture.current?.getBoundingClientRect();
    const push = opening ? pace.push : 0;
    const plunge = () => {
      setPushing(false);
      zoom.current?.cancel();
      zoom.current = opening
        ? (cabinet.current?.animate(zoomFrames(opening, push ? PUSH_SCALE : 1), { duration: pace.zoom, fill: "forwards" }) ?? null)
        : null;
      scene?.goTo(shots.inside, pace.zoom, null);
    };
    if (opening && push) {
      // Take C: a beat on the cabinet before the plunge.
      setPushing(true);
      zoom.current =
        cabinet.current?.animate(pushFrames(opening), { duration: push, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" }) ?? null;
      later(push, plunge);
    } else {
      plunge();
    }
    later(push + pace.flash, () => setFlash(true));
    later(push + pace.zoom, () => {
      if (runtime.current) {
        runtime.current.screenRect = null;
        runtime.current.goTo(shots[focusedRef.current], pace.settle, focusedRef.current);
      }
    });
    later(push + pace.flash + 260, () => setFlash(false));
    later(push + pace.zoom + pace.settle, () => {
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
      const card = cards[compare.current.burst] * (light.current ? 0.8 : 1);
      if (reduced.current) {
        // A static title card, or the plain cut, then the page.
        setBurst({ item: page, cut: card ? 0 : 2 });
        later(timing.reduced, () => go(page));
        return;
      }
      const cut = () => {
        setBurst({ item: page, cut: 1 });
        const scene = runtime.current;
        const pace = light.current ? { ...timing, ...lightTiming } : timing;
        if (page === "work") {
          // Booster cut, then the red-lens cut into the blog masthead.
          if (scene) scene.goTo(scene.boosterShot, 0, null);
          later(pace.burst, () => setBurst({ item: page, cut: 2 }));
          later(pace.burst + pace.lens, () => go(page));
        } else {
          // Placeholder: a zoom on desktop, a single held cut on phones.
          const shot = shots[page];
          scene?.goTo({ ...shot, fov: shot.fov * 0.55 }, light.current ? 0 : pace.placeholder, null);
          later(pace.placeholder, () => go(page));
        }
      };
      if (card) {
        setBurst({ item: page, cut: 0 });
        later(card, cut);
      } else {
        cut();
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
      data-coin={look.coin ? "spin" : undefined}
      data-depth={look.depth || undefined}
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
            {(phase === "arcade" || pushing) && (
              <button
                type="button"
                className={styles.insertCoin}
                data-pushing={pushing || undefined}
                tabIndex={pushing ? -1 : undefined}
                aria-label="Insert coin: enter the arcade"
              >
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
        {look.coin && (
          // Remounts on each focus so the coin does its arrival half-spin.
          <span
            key={focused}
            className={styles.menuCoin}
            aria-hidden="true"
            style={{ left: labelLayout.coin.x, top: labelLayout.ys[menuItems.indexOf(focused)] - 4, width: labelLayout.coin.size, height: labelLayout.coin.size }}
          />
        )}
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
          {burst.cut === 0 && (
            <span className={styles.card}>
              <span className={styles.cardWord} data-word={labels[burst.item].toUpperCase()}>
                {labels[burst.item].toUpperCase()}
              </span>
            </span>
          )}
          {burst.cut === 1 && (
            <>
              <span className={styles.burstBand} />
              <span className={styles.burstWord}>{labels[burst.item].toUpperCase()}</span>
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
