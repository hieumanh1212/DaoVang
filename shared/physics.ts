// Hình học của móc câu — server và client dùng chung nên cả 2 máy thấy móc ở cùng một chỗ
import type { ClawView, Hero, ItemView } from './protocol';

export const WORLD = { w: 1000, h: 680, groundY: 118 } as const;

/** Trục quay của móc (ròng rọc) của mỗi nhân vật */
export const PIVOTS: Record<Hero, { x: number; y: number }> = {
  bubu: { x: 410, y: 104 },
  dudu: { x: 590, y: 104 },
};

export const CLAW = {
  /** Độ dài dây khi đang đung đưa */
  rest: 30,
  /** Bán kính va chạm của móc */
  radius: 12,
  extendSpeed: 640,
  /** Tốc độ kéo về khi không móc được gì */
  emptySpeed: 950,
  /** Tốc độ kéo về sau khi cho nổ thuốc nổ */
  boomSpeed: 1100,
  /** Biên độ đung đưa (radian) ≈ 72° */
  swingAmp: 1.26,
  /** Tốc độ pha dao động (radian/giây) */
  swingSpeed: 1.9,
  /** Màn gió: dao động nhanh hơn bấy nhiêu lần */
  windSpeed: 1.45,
  /**
   * Chấp nhận lệnh thả móc trễ tối đa bấy nhiêu ms (bù độ trễ mạng).
   * Mạng điện thoại hay trễ quá 0,4 giây: nếu cắt bớt thì server tính ra góc khác góc người chơi thấy lúc bấm.
   */
  fireLag: 1500,
} as const;

/** Bán kính vụ nổ của thùng thuốc nổ */
export const TNT_RADIUS = 150;

export interface Vec {
  x: number;
  y: number;
}

export const dirOf = (angle: number): Vec => ({ x: Math.sin(angle), y: Math.cos(angle) });

/** Pha dao động tại thời điểm t */
export function swingPhase(c: ClawView, t: number): number {
  if (c.state !== 'swing') return c.phase;
  const speed = CLAW.swingSpeed * (c.wind ? CLAW.windSpeed : 1);
  return c.phase + (speed * Math.max(0, t - c.at)) / 1000;
}

/** Góc móc theo pha. Gió: trộn thêm dao động lệch nhịp nên móc đưa không đều, khó canh hơn. */
export function swingAngle(phase: number, wind: boolean): number {
  const k = wind ? 0.72 * Math.sin(phase) + 0.28 * Math.sin(2.35 * phase + 0.6) : Math.sin(phase);
  return CLAW.swingAmp * k;
}

export function clawAngle(c: ClawView, t: number): number {
  if (c.state !== 'swing') return c.angle;
  return swingAngle(swingPhase(c, t), c.wind);
}

export function clawLen(c: ClawView, t: number): number {
  if (c.state === 'swing') return CLAW.rest;
  if (c.state === 'hold') return c.len;
  const clamped = Math.min(Math.max(t, c.at), c.endsAt);
  return Math.max(CLAW.rest, c.len + (c.speed * (clamped - c.at)) / 1000);
}

export function tipOf(pivot: Vec, angle: number, len: number): Vec {
  const d = dirOf(angle);
  return { x: pivot.x + d.x * len, y: pivot.y + d.y * len };
}

/** Khoảng cách từ p theo hướng d tới khi chạm mép trái / phải / đáy */
export function rayToWall(p: Vec, d: Vec): number {
  const pad = CLAW.radius;
  let best = Infinity;
  if (d.x > 1e-6) best = Math.min(best, (WORLD.w - pad - p.x) / d.x);
  if (d.x < -1e-6) best = Math.min(best, (pad - p.x) / d.x);
  if (d.y > 1e-6) best = Math.min(best, (WORLD.h - pad - p.y) / d.y);
  return best;
}

/** Quãng đường dọc tia tới khi móc chạm vào món (null nếu trượt) */
export function rayHit(p: Vec, d: Vec, item: Pick<ItemView, 'x' | 'y' | 'r'>): number | null {
  const rr = item.r + CLAW.radius;
  const ox = item.x - p.x;
  const oy = item.y - p.y;
  const along = ox * d.x + oy * d.y;
  if (along <= 0) return null;
  const perp2 = ox * ox + oy * oy - along * along;
  if (perp2 > rr * rr) return null;
  return Math.max(CLAW.rest, along - Math.sqrt(rr * rr - perp2));
}

/** Vị trí x của món lúc t (món di chuyển thì chạy qua lại giữa from và to) */
export function itemX(it: Pick<ItemView, 'x' | 'move'>, t: number): number {
  const m = it.move;
  if (!m) return it.x;
  const span = Math.abs(m.to - m.from);
  if (span < 1) return m.from;
  const d = ((m.speed * Math.max(0, t - m.at)) / 1000) % (2 * span);
  const k = d <= span ? d : 2 * span - d;
  return m.from + Math.sign(m.to - m.from) * k;
}

/** Hướng đang chạy của món di chuyển: 1 sang phải, -1 sang trái */
export function itemHeading(it: Pick<ItemView, 'x' | 'move'>, t: number): 1 | -1 {
  const now = itemX(it, t);
  const later = itemX(it, t + 30);
  if (later === now) return 1;
  return later > now ? 1 : -1;
}

/** Bước thời gian khi dò va chạm với món đang chạy (ms) */
const SWEEP_STEP = 6;

/**
 * Móc thả từ lúc t0 theo hướng d: món di chuyển đầu tiên chạm móc trước khi dây dài tới maxLen.
 * Mô phỏng từng bước nhỏ vì cả móc và món đều đang chạy.
 */
export function sweepHit<T extends Pick<ItemView, 'x' | 'y' | 'r' | 'move'>>(
  p: Vec,
  d: Vec,
  items: T[],
  t0: number,
  maxLen: number,
): { item: T; dist: number } | null {
  if (!items.length) return null;
  const duration = ((maxLen - CLAW.rest) / CLAW.extendSpeed) * 1000;
  for (let ms = 0; ms <= duration; ms += SWEEP_STEP) {
    const len = CLAW.rest + (CLAW.extendSpeed * ms) / 1000;
    const hit = touching({ x: p.x + d.x * len, y: p.y + d.y * len }, items, t0 + ms);
    if (hit) return { item: hit, dist: len };
  }
  return null;
}

function touching<T extends Pick<ItemView, 'x' | 'y' | 'r' | 'move'>>(tip: Vec, items: T[], t: number): T | null {
  return items.find((it) => Math.hypot(itemX(it, t) - tip.x, it.y - tip.y) <= it.r + CLAW.radius) ?? null;
}

/** Món đầu tiên móc chạm tới trong phạm vi maxLen */
export function firstHit<T extends Pick<ItemView, 'x' | 'y' | 'r'>>(
  p: Vec,
  d: Vec,
  items: T[],
  maxLen: number,
): { item: T; dist: number } | null {
  let best: { item: T; dist: number } | null = null;
  for (const item of items) {
    const dist = rayHit(p, d, item);
    if (dist !== null && dist <= maxLen && (!best || dist < best.dist)) best = { item, dist };
  }
  return best;
}

/** Móc đứng yên đung đưa, bắt đầu từ pha `phase` tại thời điểm `at` */
export const swingClaw = (at: number, phase: number, wind = false): ClawView => ({
  state: 'swing', at, phase, angle: 0, len: CLAW.rest, speed: 0, endsAt: 0, itemId: null, wind,
});
