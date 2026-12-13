import { useLayoutEffect, useRef, useState, type RefObject } from "react";

type Phase = "idle" | "entering" | "playing" | "leaving";

function zoomFrames(opening: DOMRect): Keyframe[] {
  const scale = 1.15 * Math.max(innerWidth / opening.width, innerHeight / opening.height);
  const offsetX = (innerWidth - opening.width) / 2 - opening.left;
  const offsetY = (innerHeight - opening.height) / 2 - opening.top;
  const zoom = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${scale})`;
  return [
    { transform: "translate3d(0, 0, 0) scale(1)", opacity: 1, easing: "ease-out" },
    { transform: zoom, opacity: 1, offset: 0.88 },
    { transform: zoom, opacity: 0 },
  ];
}

export function useRideDoorway(
  riding: boolean,
  token: RefObject<HTMLButtonElement | null>,
  exit: () => void,
) {
  const [phase, setPhase] = useState<Phase>("idle");
  const bezel = useRef<HTMLDivElement>(null);
  const aperture = useRef<HTMLSpanElement>(null);
  const ownsFullscreen = useRef(false);
  const restoreFocus = useRef(false);
  const expanded = phase !== "idle";

  if (riding && phase === "idle") setPhase("entering");
  if (!riding && phase === "entering") setPhase("idle");
  if (!riding && phase === "playing") setPhase("leaving");

  function requestFullscreen() {
    if (!navigator.maxTouchPoints || !document.fullscreenEnabled || document.fullscreenElement) return;
    ownsFullscreen.current = true;
    document.documentElement.requestFullscreen().then(() => {
      if (!ownsFullscreen.current && document.fullscreenElement === document.documentElement) {
        void document.exitFullscreen().catch(() => {});
      }
    }).catch(() => { ownsFullscreen.current = false; });
  }

  useLayoutEffect(() => {
    if (!expanded) {
      if (restoreFocus.current) token.current?.focus({ preventScroll: true });
      restoreFocus.current = false;
      return;
    }
    restoreFocus.current = true;
    const root = document.documentElement;
    const position = { left: window.scrollX, top: window.scrollY };
    const rootOverflow = root.style.overflow;
    const bodyOverflow = document.body.style.overflow;
    root.style.overflow = document.body.style.overflow = "hidden";
    const fullscreenChanged = () => {
      if (ownsFullscreen.current && !document.fullscreenElement) exit();
    };
    document.addEventListener("fullscreenchange", fullscreenChanged);
    return () => {
      document.removeEventListener("fullscreenchange", fullscreenChanged);
      root.style.overflow = rootOverflow;
      document.body.style.overflow = bodyOverflow;
      if (ownsFullscreen.current && document.fullscreenElement === root) {
        void document.exitFullscreen().catch(() => {});
      }
      ownsFullscreen.current = false;
      window.scrollTo({ ...position, behavior: "instant" });
    };
  }, [expanded, exit, token]);

  useLayoutEffect(() => {
    if (!expanded) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      if (phase === "leaving") setPhase("idle");
      else exit();
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [expanded, phase, exit]);

  useLayoutEffect(() => {
    if (phase !== "entering" && phase !== "leaving") return;
    const entering = phase === "entering";
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 200 : entering ? 560 : 350;
    const timer = window.setTimeout(() => setPhase(entering ? "playing" : "idle"), duration);
    const opening = aperture.current?.getBoundingClientRect();
    const animation = bezel.current?.animate(
      reduced || !opening ? [{ opacity: 1 }, { opacity: 0 }] : zoomFrames(opening),
      { duration, direction: entering ? "normal" : "reverse", fill: "both" },
    );
    return () => {
      window.clearTimeout(timer);
      animation?.cancel();
    };
  }, [phase]);

  return { phase, bezel, aperture, requestFullscreen, leave: phase === "leaving" ? () => setPhase("idle") : exit };
}
