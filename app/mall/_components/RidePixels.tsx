import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import styles from "./pixels.module.css";
import mall from "../mall.module.css";

const bindings = [
  ["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"], ["KeyW", "ArrowUp"],
  ["KeyS", "ArrowDown"], ["KeyR"],
];

const initial = {
  width: 0, height: 0, left: 0, top: 0, density: 1,
  touch: false, reduced: false, artwork: false, driving: false, keys: new Set<string>(),
};
export const Pixels = createContext(initial);

export function PixelSurface({ children, driving, expanded }: {
  children: ReactNode; driving: boolean; expanded: boolean;
}) {
  const bounds = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState(initial);
  useLayoutEffect(() => {
    const node = bounds.current!;
    const measure = () => {
      const { width, height, left, top } = node.getBoundingClientRect();
      setLayout(previous => ({ ...previous, width, height, left, top, density: devicePixelRatio }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    if (!expanded) {
      observer.observe(document.body, { box: "border-box" });
      document.addEventListener("scrollend", measure);
    }
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      document.removeEventListener("scrollend", measure);
      window.removeEventListener("resize", measure);
    };
  }, [expanded]);

  useEffect(() => {
    const image = new Image();
    const forced = matchMedia("(forced-colors: active)");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const refresh = () => setLayout(previous => ({ ...previous,
      artwork: !!image.naturalWidth && !forced.matches, reduced: reduced.matches,
    }));
    image.src = "/mall/cabinet/controls.png";
    void image.decode().then(refresh, refresh);
    forced.addEventListener("change", refresh);
    reduced.addEventListener("change", refresh);
    const coarse = matchMedia("(hover: none) and (pointer: coarse)").matches;
    const contacts = new Set<number>();
    const keys = new Set<string>();
    let touch = coarse;
    const sync = () => setLayout(previous => ({ ...previous,
      touch: contacts.size || !keys.size ? touch : false, keys: new Set(keys),
    }));
    const down = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      touch = true;
      contacts.add(event.pointerId);
      sync();
    };
    const up = (event: PointerEvent) => {
      if (!contacts.delete(event.pointerId)) return;
      if (!contacts.size && keys.size) touch = false;
      sync();
    };
    const key = (event: KeyboardEvent) => {
      if (event.repeat || !bindings.some(group => group.includes(event.code))) return;
      if (event.type === "keydown") {
        keys.add(event.code);
        if (!contacts.size) touch = false;
      } else keys.delete(event.code);
      sync();
    };
    const clear = () => { contacts.clear(); keys.clear(); sync(); };
    sync();
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", clear);
    window.addEventListener("focusout", clear);
    window.addEventListener("orientationchange", clear);
    return () => {
      forced.removeEventListener("change", refresh);
      reduced.removeEventListener("change", refresh);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", clear);
      window.removeEventListener("focusout", clear);
      window.removeEventListener("orientationchange", clear);
    };
  }, []);
  return <Pixels.Provider value={{ ...layout, driving }}>
    <div ref={bounds} aria-hidden="true" className={expanded ? styles.safe : `${mall.aperture} ${styles.glass}`} />
    {children}
  </Pixels.Provider>;
}

export function place(layout: typeof initial, left: number, top: number): CSSProperties {
  const snap = (value: number) => Math.round(Math.round(value) * layout.density) / layout.density;
  return { left: snap(left + layout.left), top: snap(top + layout.top) };
}

export function Sprite({ crop, scale = 2, left = 0, top = 0, className }: {
  crop: [number, number, number, number]; scale?: number; left?: number; top?: number; className?: string;
}) {
  const [sourceX, sourceY, width, height] = crop;
  return <span aria-hidden="true" className={`${styles.sprite} ${className ?? ""}`} style={{
    width: width * scale, height: height * scale, left: left * scale, top: top * scale, fontSize: scale,
    backgroundSize: `${359 * scale}px ${650 * scale}px`,
    backgroundPosition: `${-sourceX * scale}px ${-sourceY * scale}px`,
  }} />;
}

export function Invitation({ paused, start, control }: {
  paused: boolean; start(): void; control: React.RefObject<HTMLButtonElement | null>;
}) {
  const layout = useContext(Pixels);
  const { width, height, artwork } = layout;
  const scale = width >= 510 && height >= 388 ? 2 : 1;
  const credit = height >= 164;
  const gap = Math.max(4, Math.min(10 * scale, Math.floor(height / 4) - 37 * scale));
  const ink = (credit ? 37 : 22) * scale;
  const target = Math.max(44, ink);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const origin = place(layout, (width - 161 * scale) / 2 - scale, height - gap - ink);
  const offset = Math.min(gap, Math.floor((target - ink) / 2));
  return <button ref={control} type="button" className={styles.target} onClick={start}
    aria-label="Insert coin to start ride. Free play." aria-describedby="ride-controls-help"
    data-paused={paused || hidden} style={{ width: Math.min(width, 161 * scale), height: target,
      left: Number(origin.left) - layout.left, top: Number(origin.top) - layout.top - (target - ink - offset),
    }}>
    {artwork && width >= 164 ? <span className={styles.press} style={{ top: target - ink - offset, height: scale }}>
      <Sprite crop={[0,492,22,22]} scale={scale} className={styles.coin} />
      <Sprite crop={[90,492,135,20]} scale={scale} left={26} top={1} />
      {credit && <Sprite crop={[90,512,74,11]} scale={scale} left={45} top={26} />}
    </span> : <span className={styles.copy}>INSERT COIN</span>}
  </button>;
}

function keyboardScale({ width, height }: typeof initial) {
  return width >= 1024 && height >= 720 ? 2 : 1;
}

function useTeachingBeat(driving: boolean) {
  const anchor = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    const surface = anchor.current?.parentElement?.querySelector(".mall-ride-surface");
    if (!surface || !driving) return;
    let timers: number[] = [];
    const cancel = () => timers.forEach(timer => clearTimeout(timer));
    const schedule = (...steps: [number, number][]) => {
      cancel();
      timers = steps.map(([delay, pose]) => window.setTimeout(() => setFrame(pose), delay));
    };
    let active = surface.hasAttribute("data-active-input");
    let teaching = true;
    const fade = (delay: number) => schedule([0, 2], [delay + 60, 4], [delay + 120, 3], [delay + 180, -1]);
    const learn = window.setTimeout(() => {
      teaching = false;
      if (active) fade(0);
    }, 4000);
    schedule([0, 0], [60, 1], [120, 2]);
    const observer = new MutationObserver(() => {
      const next = surface.hasAttribute("data-active-input");
      if (next === active) return;
      active = next;
      if (active) setDismissed(true);
      if (teaching) return;
      if (active) fade(3000);
      else schedule([0, 3], [120, 2]);
    });
    observer.observe(surface, { attributeFilter: ["data-active-input"] });
    return () => { observer.disconnect(); cancel(); clearTimeout(learn); };
  }, [driving]);
  return { anchor, dismissed, frame: driving ? frame : 2 };
}

function KeyboardGuide({ cell, narrow }: { cell: number; narrow: boolean }) {
  const layout = useContext(Pixels);
  const scale = keyboardScale(layout);
  const source = cell * 123;
  const shift = cell === 0 ? 6 : cell === 1 ? 3 : 0;
  const boundaries = [15, 60, 116, 193, 284, 368];
  const groups = [[0, 2], [2, 3], [3, 4], [4, 5]];
  const pressed = (index: number) => layout.driving && bindings[index].some(code => layout.keys.has(code));
  if (!narrow) return <>
    <Sprite crop={[0,source,359,104]} scale={scale} />
    {bindings.map((keys, index) => {
      const start = index === 0 ? 0 : boundaries[index] - 9 - shift;
      const end = index === 4 ? 359 : boundaries[index + 1] - 9 - shift;
      return <Sprite key={keys[0]} crop={[start,source + 104,end - start,19]} scale={scale}
        left={start} top={pressed(index) ? 105 : 104} />;
    })}
  </>;
  return <>
    <Sprite crop={[6 - shift,source,181,27]} scale={1} />
    {groups.map(([start, end], group) => {
      const left = group % 2 ? (group === 1 ? 109 : 99) : 0;
      const top = group < 2 ? 35 : 136;
      const origin = boundaries[start] - 9 - shift;
      return <span key={start}>
        <Sprite crop={[origin,source + 30,boundaries[end] - boundaries[start],74]} scale={1} left={left} top={top} />
        {bindings.slice(start,end).map(([code], offset) => {
          const index = start + offset;
          const position = boundaries[index] - 9 - shift;
          return <Sprite key={code} crop={[position,source + 104,boundaries[index+1] - boundaries[index],19]}
            scale={1} left={left + position - origin} top={top + 74 + Number(pressed(index))} />;
        })}
      </span>;
    })}
  </>;
}

export function TeachingOverlay({ hideGuide }: { hideGuide: boolean }) {
  const layout = useContext(Pixels);
  const { width, height, touch, artwork, driving, reduced } = layout;
  const { anchor, frame, dismissed } = useTeachingBeat(driving);
  const narrow = width < 520;
  const scale = keyboardScale(layout);
  const fallback = !artwork || (touch ? width < 288 : narrow ? height < 560 || width < 310 : height < 340);
  const top = touch ? width < 382 ? 68 : 20 : Math.max(12, 9 * scale);
  const guideBottom = top + (touch ? 34 : narrow ? 229 : 123 * scale);
  const size = touch || width < 720 ? 3 : 6;
  const center = height * (touch ? 0.29 : 0.36);
  const title = height >= 350 && size * 61 <= width * 0.84 && center - size * 4 >= guideBottom + 16
    && center + size * 4 + 16 < height * 0.45;
  const cell = reduced || frame === 4 ? 2 : frame;
  const alpha = frame === -1 ? 0 : reduced ? 1 : frame === 4 ? 0.5 : touch || fallback ? [0.25,0.7,1,0.25][cell] : 1;
  return <div ref={anchor} className={styles.overlay} aria-hidden="true">
    <div className={styles.title} data-dismissed={dismissed} style={{
      ...place(layout, (width - 61 * size) / 2, center - size * 4), visibility: title && driving ? "visible" : "hidden",
    }}>
      {artwork ? <Sprite crop={[120,580,61,8]} scale={size} /> : <span className={styles.copy}>RIDE WITH ME</span>}
    </div>
    <div className={styles.guide} data-ride-guide={touch ? "touch" : "keyboard"} data-frame={reduced && frame !== -1 ? 2 : frame} style={{
      ...place(layout, touch ? 12 : Math.max(12, 9 * scale), top), opacity: alpha,
      width: touch ? 264 : narrow ? 186 : 359 * scale,
      height: fallback ? 44 : touch ? 34 : narrow ? 230 : 124 * scale,
      visibility: hideGuide && !touch ? "hidden" : "visible",
    }}>
      {frame !== -1 && (fallback ? <span className={styles.copy}>
        {touch ? "HOLD GO · ← STEER →" : <>A/D STEER · W GO<br />S BRAKE · R RESET</>}
      </span> : touch ? <Sprite crop={[180,540,132,17]} /> : <KeyboardGuide cell={cell} narrow={narrow} />)}
    </div>
  </div>;
}

export function Ticket({ leave }: { leave(): void }) {
  const layout = useContext(Pixels);
  const small = layout.touch || layout.width < 520;
  const scale = small ? 2 : keyboardScale(layout);
  const width = small ? 90 : 113 * scale;
  const height = small ? 48 : Math.max(44, 32 * scale);
  const right = small ? 14 : 12 * scale;
  const top = small ? 13 : 12 * scale;
  return <button type="button" className={`${styles.target} ${styles.exit}`} aria-label="Exit ride" data-ride-utility="exit"
    onMouseDown={event => event.preventDefault()} onClick={leave}
    style={{ ...place(layout, layout.width - width - right, top), width, height }}>
    {layout.artwork ? <span className={styles.press} style={{ top: small ? 7 : 0, height: scale }}>
      <Sprite crop={small ? [312,540,45,17] : [230,492,113,32]} scale={scale} />
    </span> : <span className={styles.copy}>EXIT</span>}
  </button>;
}
