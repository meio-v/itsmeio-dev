// ── TUNABLES ──────────────────────────────────────────────
const TAP_GAIN = 42; // internal points per tap
const TAP_RELIEF = 40; // drain suppression per tap
const RELIEF_CAP = 230; // max accumulated drain suppression
const RELIEF_DECAY = 0.92; // how fast relief fades per tick (0-1)
const MIN_DRAIN = 6; // floor drain per tick

// Drain curve breakpoints (per 50ms tick)
const DRAIN_ZONE_1_END = 400;
const DRAIN_ZONE_2_END = 750; // momentum kicks in earlier
const DRAIN_ZONE_1_MAX = 48;
const DRAIN_ZONE_2_MAX = 100; // smoother mid-zone
const DRAIN_ZONE_3_MAX = 220; // steeper wall — relief barely overcomes it

// Big push — bonus points when crossing threshold
const PUSH_THRESHOLD = 900;
const PUSH_AMOUNT = 40;

export const FEVER_THRESHOLD = 1000;
export const FEVER_DURATION = 6000; // ms

export const TICK_INTERVAL = 50; // 20 ticks/sec

const LEVELS = [
  { name: "IDLE", min: 0, multi: 1, tier: "idle" as const },
  { name: "ACTIVE", min: 30, multi: 1, tier: "active" as const },
  { name: "HEATED", min: 150, multi: 2, tier: "hot" as const },
  { name: "ON FIRE", min: 400, multi: 3, tier: "fire" as const },
  { name: "\u2605 FEVER \u2605", min: 1000, multi: 5, tier: "fever" as const },
];
// ── END TUNABLES ──────────────────────────────────────────

export type Tier = (typeof LEVELS)[number]["tier"];

export const STORAGE_KEY = "squish_cat_total";

export function getScaleFactor(n: number): number {
  if (n < 10_000) return 1;
  return 10 ** (Math.floor(Math.log10(n)) - 2);
}

export function formatCount(n: number): string {
  if (n < 10_000) return n.toLocaleString("en-US");
  const units = [
    { val: 1e15, suffix: "Q" },
    { val: 1e12, suffix: "T" },
    { val: 1e9, suffix: "B" },
    { val: 1e6, suffix: "M" },
    { val: 1e3, suffix: "K" },
  ];
  for (const u of units) {
    if (n >= u.val) {
      const v = n / u.val;
      if (v < 10) return v.toFixed(2) + u.suffix;
      if (v < 100) return v.toFixed(1) + u.suffix;
      return Math.floor(v) + u.suffix;
    }
  }
  return n.toLocaleString("en-US");
}

export interface EngineState {
  iPoints: number;
  decayReduction: number;
  pushFired: boolean;
  feverMode: boolean;
  feverTimer: ReturnType<typeof setTimeout> | null;
  tapTimes: number[];
  sessionSquishes: number;
  totalSquishes: number;
  globalTotal: number;
  globalVisitors: number;
}

export function getLevel(e: EngineState) {
  if (e.feverMode) return LEVELS[4];
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (e.iPoints >= LEVELS[i].min) return LEVELS[i];
  }
  return LEVELS[0];
}

export function decayTick(e: EngineState) {
  if (e.feverMode) return;
  let baseDrain: number;
  if (e.iPoints <= DRAIN_ZONE_1_END) {
    baseDrain = (e.iPoints / FEVER_THRESHOLD) * DRAIN_ZONE_1_MAX;
  } else if (e.iPoints <= DRAIN_ZONE_2_END) {
    const mid =
      (e.iPoints - DRAIN_ZONE_1_END) / (DRAIN_ZONE_2_END - DRAIN_ZONE_1_END);
    baseDrain = DRAIN_ZONE_1_MAX + mid * (DRAIN_ZONE_2_MAX - DRAIN_ZONE_1_MAX);
  } else {
    const final =
      (e.iPoints - DRAIN_ZONE_2_END) / (FEVER_THRESHOLD - DRAIN_ZONE_2_END);
    baseDrain =
      DRAIN_ZONE_2_MAX +
      final * final * (DRAIN_ZONE_3_MAX - DRAIN_ZONE_2_MAX);
  }
  const effectiveDrain = Math.max(MIN_DRAIN, baseDrain - e.decayReduction);
  e.decayReduction *= RELIEF_DECAY;
  e.iPoints = Math.max(0, e.iPoints - effectiveDrain);
  if (e.iPoints < PUSH_THRESHOLD) e.pushFired = false;

  // Clean reset at idle
  if (e.iPoints === 0) {
    e.decayReduction = 0;
    e.pushFired = false;
    e.tapTimes = [];
  }
}

export function createEngine(): EngineState {
  return {
    iPoints: 0,
    decayReduction: 0,
    pushFired: false,
    feverMode: false,
    feverTimer: null,
    tapTimes: [],
    sessionSquishes: 0,
    totalSquishes: 0,
    globalTotal: 0,
    globalVisitors: 0,
  };
}

export function awardSquish(eng: EngineState) {
  // Internal engine
  if (!eng.feverMode) {
    eng.iPoints = Math.min(FEVER_THRESHOLD, eng.iPoints + TAP_GAIN);
    eng.decayReduction = Math.min(
      RELIEF_CAP,
      eng.decayReduction + TAP_RELIEF
    );

    // Big push near threshold
    if (eng.iPoints >= PUSH_THRESHOLD && !eng.pushFired) {
      eng.pushFired = true;
      eng.iPoints = Math.min(FEVER_THRESHOLD, eng.iPoints + PUSH_AMOUNT);
    }

    if (eng.iPoints >= FEVER_THRESHOLD) {
      eng.feverMode = true;
    }
  }

  // External: scaled + multiplied count
  const level = getLevel(eng);
  const scale = getScaleFactor(eng.totalSquishes);
  const added = scale * level.multi;
  eng.totalSquishes += added;
  eng.sessionSquishes += added;
  return added;
}
