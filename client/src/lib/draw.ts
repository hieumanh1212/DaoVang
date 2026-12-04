// Vẽ toàn bộ bãi đào lên Canvas (toạ độ thế giới 1000 × 680, xem shared/physics.ts)
import { ITEMS } from '../../../shared/items';
import { CLAW, PIVOTS, WORLD, clawAngle, clawLen, dirOf, itemHeading, itemX, tipOf, type Vec } from '../../../shared/physics';
import type { Hero, ItemView, PlayerView, RoomView } from '../../../shared/protocol';
import { drawBear, drawItem, drawMole, drawSparkle } from './shapes';
import { spriteFor } from './sprites';

type Ctx = CanvasRenderingContext2D;

export interface FloatText { id: number; text: string; color: string; x: number; y: number; born: number }
export interface Boom { id: number; x: number; y: number; r: number; born: number }
export interface Bubble { id: number; hero: Hero; emoji: string; born: number }
export interface Banner { id: number; text: string; color: string; born: number }

export interface Effects {
  floats: FloatText[];
  booms: Boom[];
  bubbles: Bubble[];
  banners: Banner[];
  /** Lúc động đất gần nhất (rung màn hình) */
  shakeAt: number;
}

export interface Scene {
  room: RoomView;
  you: string | null;
  /** Giờ server ước lượng (dùng để nội suy móc câu) */
  t: number;
  /** Giờ máy (dùng cho hiệu ứng) */
  now: number;
  fx: Effects;
}

const HERO_SIDE: Record<Hero, number> = { bubu: -1, dudu: 1 };
const SPRITE_H = 104;

// ───────────────────────── Nền ─────────────────────────

const LAYERS = [
  { y: 240, amp: 22, color: '#d69c60' },
  { y: 400, amp: 30, color: '#c4844b' },
  { y: 545, amp: 26, color: '#b0703b' },
];

function wave(ctx: Ctx, baseY: number, amp: number, seed: number) {
  ctx.beginPath();
  ctx.moveTo(0, WORLD.h);
  for (let x = 0; x <= WORLD.w; x += 20) {
    const y = baseY + Math.sin(x / 140 + seed) * amp + Math.sin(x / 57 + seed * 2) * amp * 0.3;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(WORLD.w, WORLD.h);
  ctx.closePath();
}

function drawSkyBand(ctx: Ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, WORLD.groundY);
  g.addColorStop(0, '#fff3a6');
  g.addColorStop(1, '#ffc93c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD.w, WORLD.groundY);
  ctx.fillStyle = '#c98a55';
  ctx.fillRect(0, WORLD.groundY - 8, WORLD.w, 8);
  ctx.fillStyle = '#8f5a32';
  ctx.fillRect(0, WORLD.groundY - 2, WORLD.w, 2);
}

function drawDirt(ctx: Ctx) {
  ctx.fillStyle = '#e6b37c';
  ctx.fillRect(0, WORLD.groundY, WORLD.w, WORLD.h - WORLD.groundY);
  LAYERS.forEach((l, i) => {
    wave(ctx, l.y, l.amp, i * 1.7);
    ctx.fillStyle = l.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,210,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  ctx.fillStyle = 'rgba(90,50,20,0.12)';
  for (let i = 0; i < 160; i++) {
    const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * WORLD.w;
    const y = WORLD.groundY + (Math.sin(i * 47.3) * 0.5 + 0.5) * (WORLD.h - WORLD.groundY);
    ctx.fillRect(x, y, 3, 2);
  }
}

let bgCache: HTMLCanvasElement | null = null;

function background(): HTMLCanvasElement {
  if (bgCache) return bgCache;
  const c = document.createElement('canvas');
  c.width = WORLD.w * 2;
  c.height = WORLD.h * 2;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  drawSkyBand(ctx);
  drawDirt(ctx);
  bgCache = c;
  return c;
}

// ───────────────────────── Móc câu ─────────────────────────

function drawClawHead(ctx: Ctx, tip: Vec, angle: number, closed: boolean) {
  ctx.save();
  ctx.translate(tip.x, tip.y);
  ctx.rotate(-angle);
  const spread = closed ? 0.25 : 0.7;
  ctx.strokeStyle = '#3d3d44';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.quadraticCurveTo(s * 16 * spread + s * 6, 6, s * 6 * spread, 16);
    ctx.stroke();
  }
  ctx.fillStyle = '#6b6b74';
  ctx.beginPath();
  ctx.arc(0, -4, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function heldItem(room: RoomView, p: PlayerView): ItemView | null {
  if (p.claw.state !== 'retract' || p.claw.itemId === null) return null;
  return room.items.find((it) => it.id === p.claw.itemId) ?? null;
}

const clawTip = (p: PlayerView, t: number) => tipOf(PIVOTS[p.hero], clawAngle(p.claw, t), clawLen(p.claw, t));

/** Vàng siêu to đang được 2 móc cùng kéo: vẽ 1 lần ở giữa 2 đầu móc */
function drawCarriedMega(ctx: Ctx, scene: Scene) {
  const crew = scene.room.players.filter((p) => heldItem(scene.room, p)?.kind === 'goldMega');
  if (!crew.length) return;
  const item = heldItem(scene.room, crew[0])!;
  const tips = crew.map((p) => clawTip(p, scene.t));
  const x = tips.reduce((s, v) => s + v.x, 0) / tips.length;
  const y = tips.reduce((s, v) => s + v.y, 0) / tips.length + item.r * 0.8;
  drawItem(ctx, item.kind, x, y, item.r, item.id, scene.now);
}

function drawRope(ctx: Ctx, scene: Scene, p: PlayerView) {
  const pivot = PIVOTS[p.hero];
  const angle = clawAngle(p.claw, scene.t);
  const len = clawLen(p.claw, scene.t);
  const tip = tipOf(pivot, angle, len);
  ctx.strokeStyle = '#2b2b2b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pivot.x, pivot.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();
  const item = heldItem(scene.room, p);
  if (item && item.kind !== 'goldMega') {
    const d = dirOf(angle);
    const at = item.r * 0.7 + CLAW.radius * 0.6;
    drawItem(ctx, item.kind, tip.x + d.x * at, tip.y + d.y * at, item.r, item.id, scene.now);
  }
  drawClawHead(ctx, tip, angle, !!item || p.claw.state === 'hold');
}

// ───────────────────────── Nhân vật ─────────────────────────

function spriteBox(sprite: HTMLCanvasElement) {
  const k = SPRITE_H / sprite.height;
  return { w: sprite.width * k, h: SPRITE_H };
}

function drawCharacter(ctx: Ctx, hero: Hero, skin: number, x: number, bottom: number) {
  const sprite = spriteFor(hero, skin);
  if (!sprite) return drawBear(ctx, hero, x, bottom, SPRITE_H - 6);
  const { w, h } = spriteBox(sprite);
  ctx.drawImage(sprite, x - w / 2, bottom - h, w, h);
}

function drawReel(ctx: Ctx, pivot: Vec, spin: number) {
  ctx.fillStyle = '#9c6136';
  ctx.strokeStyle = '#4b2a12';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pivot.x - 26, WORLD.groundY - 6);
  ctx.lineTo(pivot.x - 12, pivot.y - 22);
  ctx.lineTo(pivot.x + 12, pivot.y - 22);
  ctx.lineTo(pivot.x + 26, WORLD.groundY - 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.translate(pivot.x, pivot.y - 18);
  ctx.rotate(spin);
  ctx.fillStyle = '#3a3a40';
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9c9cf';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-17, 0);
  ctx.lineTo(17, 0);
  ctx.moveTo(0, -17);
  ctx.lineTo(0, 17);
  ctx.stroke();
  ctx.restore();
}

function drawYouMarker(ctx: Ctx, x: number, y: number, now: number) {
  const bob = Math.sin(now / 200) * 3;
  ctx.fillStyle = '#ff4d6d';
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 12 + bob);
  ctx.lineTo(x + 8, y - 12 + bob);
  ctx.lineTo(x, y + bob);
  ctx.closePath();
  ctx.fill();
}

function drawMiner(ctx: Ctx, scene: Scene, p: PlayerView) {
  const pivot = PIVOTS[p.hero];
  const pulling = p.claw.state === 'retract';
  const spin = clawLen(p.claw, scene.t) / 17;
  const bob = pulling ? -Math.abs(Math.sin(scene.now / 90)) * 5 : 0;
  const cx = pivot.x + HERO_SIDE[p.hero] * 66;
  drawReel(ctx, pivot, spin);
  ctx.save();
  if (!p.connected) ctx.globalAlpha = 0.4;
  drawCharacter(ctx, p.hero, p.skin, cx, WORLD.groundY - 4 + bob);
  ctx.restore();
  if (p.id === scene.you) drawYouMarker(ctx, cx, 14, scene.now);
}

// ───────────────────────── Hiệu ứng ─────────────────────────

const FLOAT_MS = 1400;
const BOOM_MS = 650;
const BUBBLE_MS = 2200;
const BANNER_MS = 1800;
const SHAKE_MS = 900;

/** Chữ lớn giữa màn hình (combo, nhiệm vụ, vàng siêu to…), mới nhất ở trên */
function drawBanners(ctx: Ctx, list: Banner[], now: number) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = "800 40px 'Baloo 2', sans-serif";
  ctx.lineWidth = 7;
  list.slice(-2).forEach((b, i, shown) => {
    const k = (now - b.born) / BANNER_MS;
    if (k < 0 || k > 1) return;
    const y = 250 - (shown.length - 1 - i) * 50 - Math.min(1, k * 6) * 10;
    ctx.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1;
    ctx.strokeStyle = '#fff';
    ctx.strokeText(b.text, WORLD.w / 2, y);
    ctx.fillStyle = b.color;
    ctx.fillText(b.text, WORLD.w / 2, y);
  });
  ctx.globalAlpha = 1;
}

/** Độ rung màn hình lúc động đất (đơn vị thế giới) */
function shakeOffset(fx: Effects, now: number): Vec {
  const k = (now - fx.shakeAt) / SHAKE_MS;
  if (k < 0 || k > 1) return { x: 0, y: 0 };
  const amp = 9 * (1 - k);
  return { x: Math.sin(now / 23) * amp, y: Math.cos(now / 31) * amp };
}

function drawFloats(ctx: Ctx, list: FloatText[], now: number) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = "800 34px 'Baloo 2', sans-serif";
  ctx.lineWidth = 5;
  for (const f of list) {
    const k = (now - f.born) / FLOAT_MS;
    if (k < 0 || k > 1) continue;
    ctx.globalAlpha = 1 - k * k;
    ctx.strokeStyle = '#fff';
    ctx.strokeText(f.text, f.x, f.y - k * 50);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - k * 50);
  }
  ctx.globalAlpha = 1;
}

function drawBooms(ctx: Ctx, list: Boom[], now: number) {
  for (const b of list) {
    const k = (now - b.born) / BOOM_MS;
    if (k < 0 || k > 1) continue;
    const r = b.r * (0.3 + 0.7 * Math.sqrt(k));
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
    g.addColorStop(0, `rgba(255,255,200,${1 - k})`);
    g.addColorStop(0.4, `rgba(255,160,40,${0.9 * (1 - k)})`);
    g.addColorStop(1, 'rgba(200,40,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBubbles(ctx: Ctx, list: Bubble[], now: number) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '30px sans-serif';
  for (const b of list) {
    const k = (now - b.born) / BUBBLE_MS;
    if (k < 0 || k > 1) continue;
    const x = PIVOTS[b.hero].x + HERO_SIDE[b.hero] * 118;
    const y = 50 - Math.min(1, k * 8) * 6;
    ctx.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#1b1b1f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x - 30, y - 26, 60, 52, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#000';
    ctx.fillText(b.emoji, x, y + 2);
  }
  ctx.globalAlpha = 1;
}

/** Bỏ các hiệu ứng đã hết hạn */
export function pruneEffects(fx: Effects, now: number) {
  fx.floats = fx.floats.filter((f) => now - f.born < FLOAT_MS);
  fx.booms = fx.booms.filter((b) => now - b.born < BOOM_MS);
  fx.bubbles = fx.bubbles.filter((b) => now - b.born < BUBBLE_MS);
  fx.banners = fx.banners.filter((b) => now - b.born < BANNER_MS);
}

// ───────────────────────── Màn đêm tối ─────────────────────────

let nightCanvas: HTMLCanvasElement | null = null;
const NIGHT_SCALE = 0.5;

function lightHole(ctx: Ctx, x: number, y: number, r: number) {
  const g = ctx.createRadialGradient(x, y, r * 0.35, x, y, r);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Bóng tối phủ bãi đào, chỉ sáng quanh đầu móc của cả 2 người (vẽ ở nửa độ phân giải cho nhẹ) */
function drawNight(ctx: Ctx, scene: Scene) {
  const c = (nightCanvas ??= document.createElement('canvas'));
  if (c.width !== WORLD.w * NIGHT_SCALE) {
    c.width = WORLD.w * NIGHT_SCALE;
    c.height = WORLD.h * NIGHT_SCALE;
  }
  const n = c.getContext('2d')!;
  n.setTransform(NIGHT_SCALE, 0, 0, NIGHT_SCALE, 0, 0);
  n.clearRect(0, 0, WORLD.w, WORLD.h);
  n.fillStyle = 'rgba(8,6,24,0.96)';
  n.fillRect(0, WORLD.groundY, WORLD.w, WORLD.h - WORLD.groundY);
  n.globalCompositeOperation = 'destination-out';
  for (const p of scene.room.players) {
    const tip = clawTip(p, scene.t);
    lightHole(n, tip.x, tip.y, 95);
    lightHole(n, PIVOTS[p.hero].x, WORLD.groundY, 70);
  }
  n.globalCompositeOperation = 'source-over';
  ctx.drawImage(c, 0, 0, WORLD.w, WORLD.h);
}

// ───────────────────────── Lớp nền (đất + các món nằm yên) ─────────────────────────
// Vẽ đất và vàng / đá tốn nhiều công (gradient, đường cong) nên chỉ vẽ lại khi bãi đào thay đổi,
// mỗi khung hình chỉ dán lại 1 ảnh — đỡ giật trên điện thoại.

interface Ground {
  canvas: HTMLCanvasElement | null;
  /** Bãi đào của tin phòng gần nhất (đổi tham chiếu mỗi khi server gửi tin) */
  items: ItemView[] | null;
  held: string;
  /** Các món nằm yên đã vẽ: id + vị trí. Tin mới mà các món này không đổi thì không vẽ lại. */
  sig: string;
  /** Kim cương nằm yên (vẽ tia lấp lánh mỗi khung hình) */
  diamonds: ItemView[];
  w: number;
  h: number;
}

const ground: Ground = { canvas: null, items: null, held: '', sig: '', diamonds: [], w: 0, h: 0 };

const heldKey = (room: RoomView) =>
  room.players.map((p) => (p.claw.state === 'retract' ? p.claw.itemId : '')).join(',');

/** Các món nằm yên (vẽ sẵn vào lớp nền) */
const lying = (room: RoomView, held: string) => {
  const ids = new Set(held.split(','));
  return room.items.filter((it) => !it.move && !ids.has(String(it.id)));
};

/** Chuột chũi, túi trôi: vẽ mỗi khung hình theo giờ server (bị móc nhắm vẫn chạy tới khi móc chạm) */
function drawMovers(ctx: Ctx, scene: Scene) {
  for (const it of scene.room.items) {
    if (!it.move) continue;
    const x = itemX(it, scene.t);
    if (it.kind === 'bag') drawItem(ctx, it.kind, x, it.y, it.r, it.id, scene.now);
    else drawMole(ctx, x, it.y, it.r, itemHeading(it, scene.t), it.kind === 'moleGem');
  }
}

function groundLayer(room: RoomView, w: number, h: number): HTMLCanvasElement {
  const sameSize = ground.canvas && ground.w === w && ground.h === h;
  if (sameSize && ground.items === room.items) return ground.canvas!;
  const held = heldKey(room);
  const still = lying(room, held);
  const sig = still.map((it) => `${it.id}:${it.x}:${it.y}`).join('|');
  Object.assign(ground, { items: room.items, held });
  if (sameSize && sig === ground.sig) return ground.canvas!;
  const c = ground.canvas ?? document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const ctx = c.getContext('2d')!;
  ctx.setTransform(w / WORLD.w, 0, 0, w / WORLD.w, 0, 0);
  ctx.drawImage(background(), 0, 0, WORLD.w, WORLD.h);
  for (const it of still) drawItem(ctx, it.kind, it.x, it.y, ITEMS[it.kind].r, it.id, null);
  Object.assign(ground, { canvas: c, sig, diamonds: still.filter((it) => it.kind === 'diamond'), w, h });
  return c;
}

/** Tia lấp lánh của kim cương nằm yên (danh sách tính sẵn khi vẽ lớp nền) */
function drawSparkles(ctx: Ctx, now: number) {
  for (const it of ground.diamonds) drawSparkle(ctx, it.x, it.y, ITEMS[it.kind].r, now);
}

// ───────────────────────── Tổng ─────────────────────────

/** ctx đã đặt sẵn tỉ lệ k (đơn vị thế giới → điểm ảnh của canvas) */
export function drawScene(ctx: Ctx, scene: Scene) {
  const { width, height } = ctx.canvas;
  const m = ctx.getTransform();
  const shake = shakeOffset(scene.fx, scene.now);
  // Rung theo số điểm ảnh tròn: dán lớp nền đúng lưới điểm ảnh, không phải nội suy lại cả ảnh
  const dx = Math.round(shake.x * m.a);
  const dy = Math.round(shake.y * m.d);
  ctx.setTransform(1, 0, 0, 1, dx, dy);
  ctx.drawImage(groundLayer(scene.room, width, height), 0, 0);
  ctx.setTransform(m.a, 0, 0, m.d, dx, dy);
  drawMovers(ctx, scene);
  for (const p of scene.room.players) drawRope(ctx, scene, p);
  drawCarriedMega(ctx, scene);
  if (scene.room.special === 'night') drawNight(ctx, scene);
  drawSparkles(ctx, scene.now);
  for (const p of scene.room.players) drawMiner(ctx, scene, p);
  ctx.setTransform(m);
  drawBooms(ctx, scene.fx.booms, scene.now);
  drawFloats(ctx, scene.fx.floats, scene.now);
  drawBubbles(ctx, scene.fx.bubbles, scene.now);
  drawBanners(ctx, scene.fx.banners, scene.now);
}

/** Vị trí hiện chữ "+$" bay lên: cạnh ròng rọc của người kiếm được */
export const cashAnchor = (hero: Hero): Vec => ({ x: PIVOTS[hero].x + HERO_SIDE[hero] * 130, y: 150 });
