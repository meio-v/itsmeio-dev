"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, type ReactNode } from "react";

const DURATION = 800;
const hidden = "inset(0 0 100% 0)";

/**
 * Draws the reading column top to bottom over 800 ms on each page change, and
 * gives content that scrolls into view one 800 ms reveal. Any click, tap, key
 * or wheel finishes running reveals without swallowing the input. Reduced
 * motion shows everything at once.
 */
export function DrawIn({ children, className }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useLayoutEffect(() => {
    const node = root.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const running = new Set<Animation>();
    const track = (animation: Animation) => {
      running.add(animation);
      animation.addEventListener("finish", () => running.delete(animation));
      animation.addEventListener("cancel", () => running.delete(animation));
    };

    const rect = node.getBoundingClientRect();
    const visible = Math.max(0, Math.min(rect.height, window.innerHeight - rect.top));
    track(node.animate([{ clipPath: hidden }, { clipPath: `inset(0 0 ${rect.height - visible}px 0)` }], { duration: DURATION, easing: "linear" }));

    const pending = new Set(
      Array.from(node.querySelectorAll<HTMLElement>("[data-reveal] > *, [data-reveal-item]")).filter(
        (element) => element.getBoundingClientRect().top >= window.innerHeight,
      ),
    );
    for (const element of pending) element.style.clipPath = hidden;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement;
        if (!entry.isIntersecting || !pending.delete(element)) continue;
        observer.unobserve(element);
        element.style.clipPath = "";
        track(element.animate([{ clipPath: hidden }, { clipPath: "inset(0 0 0 0)" }], { duration: DURATION, easing: "linear" }));
      }
    });
    for (const element of pending) observer.observe(element);

    const finish = () => {
      for (const animation of [...running]) animation.finish();
    };
    const options = { capture: true, passive: true } as const;
    window.addEventListener("pointerdown", finish, options);
    window.addEventListener("keydown", finish, options);
    window.addEventListener("wheel", finish, options);
    return () => {
      observer.disconnect();
      for (const animation of [...running]) animation.cancel();
      for (const element of pending) element.style.clipPath = "";
      window.removeEventListener("pointerdown", finish, options);
      window.removeEventListener("keydown", finish, options);
      window.removeEventListener("wheel", finish, options);
    };
  }, [pathname]);

  return (
    <div ref={root} className={className}>
      {children}
    </div>
  );
}
