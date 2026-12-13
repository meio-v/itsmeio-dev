import { Vector3, type PerspectiveCamera } from "three";
import type { MagazineSection, RoadStop, SceneEvent } from "../_lib/scene-contract.ts";
import { kiosks } from "./bayRoad.ts";

const tipX = 1631 / 1738;
const tipY = 826 / 1738;
const aspect = 834 / 1738;
const balloonMs = 1500;

export function popupScale(elapsed: number, reduced: boolean) {
  if (reduced || elapsed >= 150) return 1;
  return elapsed < 90 ? 0.9 + 0.14 * elapsed / 90 : 1 + 0.04 * (150 - elapsed) / 60;
}

export function crossedKiosk(previous: number, current: number, seen: ReadonlySet<MagazineSection>) {
  if (current <= previous || seen.size === kiosks.length) return;
  return kiosks.find(({ id, z }) => previous < z - 18 && current >= z - 18 && !seen.has(id));
}

export function createKioskApproach(surface: HTMLElement, emit: (event: SceneEvent) => void) {
  const seen = new Set<MagazineSection>();
  const tip = new Vector3();
  let active: typeof kiosks[number] | undefined;
  let pullIn: MagazineSection | null = null;
  let started = 0;
  let shown: MagazineSection | null = null;
  let overlap = false;

  function publish(id: MagazineSection | null, coversGuide: boolean) {
    if (shown === id && overlap === coversGuide) return;
    shown = id;
    overlap = coversGuide;
    emit({ type: "kiosk-approach", id, coversGuide });
  }

  function dismiss() {
    active = undefined;
    pullIn = null;
    publish(null, false);
  }

  function step(previous: number, current: number, stop: RoadStop | null, now: number, zone: MagazineSection | null) {
    const kiosk = crossedKiosk(previous, current, seen);
    if (kiosk) {
      dismiss();
      seen.add(kiosk.id);
      active = kiosk;
      started = now;
    }
    if (active) {
      pullIn = zone === active.id ? zone : null;
      if (current >= active.z || current < active.z - 18 || stop === active.id) dismiss();
    } else if (pullIn && (zone !== pullIn || stop === pullIn)) dismiss();
  }

  function project(camera: PerspectiveCamera, reduced: boolean, now: number) {
    if (!active) return;
    const elapsed = now - started;
    if (elapsed >= balloonMs) {
      if (!pullIn || !overlap) return dismiss();
      active = undefined;
      return publish(null, true);
    }
    camera.updateMatrixWorld();
    tip.set(-4.55, 2.25, active.z + 1).project(camera);
    if (Math.abs(tip.x) >= 1 || Math.abs(tip.y) >= 1 || Math.abs(tip.z) >= 1) return dismiss();
    const image = surface.querySelector<HTMLImageElement>(`[data-balloon="${active.id}"]`);
    if (!image?.naturalWidth) return publish(null, false);
    const viewport = surface.getBoundingClientRect();
    const anchorX = (1 + tip.x) * viewport.width / 2;
    const anchorY = (1 - tip.y) * viewport.height / 2;
    const frame = surface.parentElement;
    const guide = frame?.querySelector<HTMLElement>("[data-ride-guide]");
    const bounds = guide?.getBoundingClientRect();
    const touch = guide?.dataset.rideGuide === "touch";
    const leftClearance = touch && viewport.width < 520 && viewport.width < viewport.height ? 8 : 2;
    let width = Math.min(
      Math.min(560, viewport.width * 0.76) * popupScale(elapsed, reduced),
      (anchorX - leftClearance) / tipX, (viewport.width - anchorX - 2) / (1 - tipX), (anchorY - 4) / tipY,
    );
    const obstacles = frame?.parentElement?.querySelectorAll<HTMLElement>("[data-ride-utility], [data-ride-guide=touch]");
    for (const obstacle of obstacles ?? []) {
      const box = obstacle.getBoundingClientRect();
      if (box.top > viewport.top + anchorY + 4) continue;
      const below = (viewport.top + anchorY - box.bottom - 6) / tipY;
      const beside = (viewport.left + anchorX - box.right - 6) / tipX;
      const before = (box.left - viewport.left - anchorX - 6) / (1 - tipX);
      width = Math.min(width, Math.max(below, beside, before));
    }
    if (width <= 0) return dismiss();
    const left = anchorX - width * tipX;
    const top = anchorY - width * tipY;
    const covers = !touch && !!bounds && left < bounds.right - viewport.left && top < bounds.bottom - viewport.top
      && left + width > bounds.left - viewport.left && top + width * aspect > bounds.top - viewport.top;
    image.style.transform = `translate(${left}px, ${top}px) scale(${width / 1738})`;
    image.style.opacity = String(Math.min(1, (balloonMs - elapsed) / 150));
    publish(active.id, covers);
  }

  return { step, project, dismiss, reset() { seen.clear(); dismiss(); } };
}
