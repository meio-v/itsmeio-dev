import { useContext, useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { Pixels, place, Sprite } from "../_components/RidePixels";
import styles from "../_components/pixels.module.css";
import type { MallRideRuntime } from "./MallRideRuntime";

type Control = "left" | "right" | "go" | "brake" | "neutral";
type Runtime = RefObject<MallRideRuntime | null>;

function useTravel(direction: number, lever = false) {
  const { reduced } = useContext(Pixels);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const half = window.setTimeout(() => setFrame(previous => direction || Math.sign(previous)), direction ? 25 : 33);
    const full = window.setTimeout(() => setFrame(direction * 2), direction ? 50 : lever ? 100 : 83);
    return () => { clearTimeout(half); clearTimeout(full); };
  }, [direction, lever, reduced]);
  return reduced ? direction * 2 : frame;
}

function useContacts(runtime: Runtime) {
  const owners = useRef(new Map<number | string, Control>());
  const [input, setInput] = useState({ steer: 0, throttle: 0, brakeReverse: 0 });
  const publish = () => {
    const held = new Set(owners.current.values());
    const next = {
      steer: Number(held.has("right")) - Number(held.has("left")),
      throttle: Number(held.has("go")), brakeReverse: Number(held.has("brake")),
    };
    runtime.current?.setVirtualInput(next);
    setInput(next);
  };
  useEffect(() => {
    const contacts = owners.current;
    const clear = () => {
      contacts.clear();
      const rest = { steer: 0, throttle: 0, brakeReverse: 0 };
      runtime.current?.setVirtualInput(rest);
      setInput(rest);
    };
    window.addEventListener("blur", clear);
    window.addEventListener("orientationchange", clear);
    screen.orientation?.addEventListener("change", clear);
    return () => {
      window.removeEventListener("blur", clear);
      window.removeEventListener("orientationchange", clear);
      screen.orientation?.removeEventListener("change", clear);
      clear();
    };
  }, [runtime]);
  function release(event: PointerEvent<HTMLButtonElement>) {
    if (owners.current.delete(event.pointerId)) publish();
  }
  function target(control: Control, label: string) {
    return {
      "aria-label": label, className: styles.target,
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        owners.current.set(event.pointerId, control);
        publish();
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        if (control !== "left" && control !== "right") return;
        const current = owners.current.get(event.pointerId);
        if (!current) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const delta = event.clientX - (control === "left" ? rect.right : rect.left);
        const next = Math.abs(delta) < 3 ? "neutral" : delta < 0 ? "left" : "right";
        if (current === next) return;
        owners.current.set(event.pointerId, next);
        publish();
      },
      onPointerUp: release, onPointerCancel: release, onLostPointerCapture: release,
      onKeyDown(event: React.KeyboardEvent) {
        if (event.code !== "Space" && event.code !== "Enter") return;
        event.preventDefault();
        if (event.repeat) return;
        owners.current.set(control, control);
        publish();
      },
      onKeyUp(event: React.KeyboardEvent) {
        if ((event.code === "Space" || event.code === "Enter") && owners.current.delete(control)) publish();
      },
      onBlur() { if (owners.current.delete(control)) publish(); },
    };
  }
  return { input, target };
}

export function TouchDeck({ runtime }: { runtime: Runtime }) {
  const { driving, touch } = useContext(Pixels);
  return driving && touch ? <Hardware runtime={runtime} /> : null;
}

function Hardware({ runtime }: { runtime: Runtime }) {
  const layout = useContext(Pixels);
  const { width, height } = layout;
  const { input, target } = useContacts(runtime);
  const steer = useTravel(input.steer, true);
  const go = useTravel(input.throttle);
  const brake = useTravel(input.brakeReverse);
  const compact = width < 362;
  const artwork = layout.artwork && width >= 274 && height >= 270;
  const edge = width < 380 ? 8 : 16;
  const brakeRight = width < 380 ? 8 : width < 520 && width < height ? 28 : 52;
  const bottom = height - (height >= 600 ? 54 : 16);
  const leverHeight = compact ? (artwork ? 108 : 64) : 90;
  const pedalWidth = artwork ? 96 : Math.max(64, Math.min(96, width * 0.36 - edge));
  const goWidth = Math.min(86, pedalWidth);
  return <div className={`mall-touch-controls ${styles.deck}`} role="group" aria-label="Touch ride controls">
    <div className={styles.stick} style={{ ...place(layout, edge, bottom - leverHeight), width: compact ? 88 : 122, height: leverHeight }}>
      {artwork && <>
        {compact ? <>
          <Sprite crop={[0,604,8,21]} left={4} top={24} />
          <Sprite crop={[21,604,20,21]} left={12} top={24} />
          <Sprite crop={[53,604,8,21]} left={32} top={24} />
        </> : <>
          <Sprite crop={[0,604,61,21]} top={24} />
          <Sprite crop={[0,580,19,24]} />
          <Sprite crop={[43,580,18,24]} left={43} />
        </>}
        <Sprite crop={[19,580,24,24]} left={(compact ? 10 : 19) + steer * 2} />
      </>}
      <button type="button" {...target("left", "Steer left")}>
        {!artwork ? <span className={styles.copy}>←</span> : compact && <span className={styles.arrow}>←</span>}
      </button>
      <button type="button" {...target("right", "Steer right")}>
        {!artwork ? <span className={styles.copy}>→</span> : compact && <span className={styles.arrow}>→</span>}
      </button>
    </div>
    <button type="button" {...target("go", "Accelerate")} style={{
      ...place(layout, width - edge - goWidth, bottom - 158), width: goWidth, height: 72,
    }}>
      {artwork ? <Sprite crop={[(go || (input.throttle ? 0 : 3)) * 43,540,43,36]} /> : <span className={styles.copy}>GO</span>}
    </button>
    <button type="button" {...target("brake", "Brake")} style={{
      ...place(layout, width - brakeRight - pedalWidth, bottom - 78), width: pedalWidth, height: 78,
    }}>
      {artwork ? <>
        <Sprite crop={[64,597,48,22]} top={17} />
        <Sprite crop={[64,580,48,23]} top={brake} />
      </> : <span className={styles.copy}>BRAKE</span>}
    </button>
  </div>;
}
