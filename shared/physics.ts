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
  /** Chấp nhận lệnh thả móc trễ tối đa bấy nhiêu ms (bù độ trễ mạng) */
  fireLag: 400,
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
  return c.phase + (CLAW.swingSpeed * Math.max(0, t - c.at)) / 1000;
}

export function clawAngle(c: ClawView, t: number): number {
  if (c.state !== 'swing') return c.angle;
  return CLAW.swingAmp * Math.sin(swingPhase(c, t));
}

export function clawLen(c: ClawView, t: number): number {
  if (c.state === 'swing') return CLAW.rest;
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
export const swingClaw = (at: number, phase: number): ClawView => ({
  state: 'swing', at, phase, angle: 0, len: CLAW.rest, speed: 0, endsAt: 0, itemId: null,
});
