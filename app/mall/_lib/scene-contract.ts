import type { RideAudioState } from "../_runtime/rideAudio";

export type MagazineSection = "devlog" | "work" | "games";
export type PoiId = "currently-playing" | MagazineSection;
export type RoadStop = MagazineSection | "lookout";

export type RideControlMode = "attract" | "driving" | "paused";

export type SceneEvent =
  | { type: "sound-state"; state: RideAudioState; muted: boolean }
  | { type: "runtime-ready" }
  | { type: "runtime-interrupted"; reason: string }
  | { type: "runtime-unavailable"; reason: string }
  | { type: "entered-poi"; id: PoiId }
  | { type: "nearby-section"; id: RoadStop | null }
  | { type: "stop-hint"; visible: boolean }
  | { type: "kiosk-approach"; id: MagazineSection | null; coversGuide: boolean }
  | {
      type: "control-mode-changed";
      mode: RideControlMode;
    };

export type SceneCommand =
  | { type: "coin-audio" }
  | { type: "park-at-kiosk" }
  | { type: "reset-ride" }
  | { type: "set-control-mode"; mode: RideControlMode }
  | { type: "focus-poi"; id: PoiId }
  | { type: "set-muted"; muted: boolean }
  | { type: "set-motion-mode"; mode: "full" | "reduced" };

export interface SceneCommandPort {
  dispatch(command: SceneCommand): void;
}

export interface MallRideCanvasProps {
  children: React.ReactNode;
  featuredTitle: string | null;
  onEvent(event: SceneEvent): void;
  onPortReady(port: SceneCommandPort | null): void;
}
