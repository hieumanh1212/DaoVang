// Vẽ các món dưới lòng đất và gấu dự phòng (khi chưa có ảnh) bằng Canvas
import type { Hero, ItemKind } from '../../../shared/protocol';

type Ctx = CanvasRenderingContext2D;

/** Số giả ngẫu nhiên ổn định theo id món (để hình cục vàng giống nhau trên 2 máy) */
function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Đường viền cục méo mó (vàng, đá) */
function blobPath(ctx: Ctx, x: number, y: number, r: number, seed: number, wobble: number) {
  const n = 10;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 - wobble + wobble * hash(seed * 13 + (i % n));
    const px = x + Math.cos(a) * r * k;
    const py = y + Math.sin(a) * r * k * 0.88;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.quadraticCurveTo(x + Math.cos(a - 0.3) * r * 1.02, y + Math.sin(a - 0.3) * r * 0.9, px, py);
  }
  ctx.closePath();
}

function radial(ctx: Ctx, x: number, y: number, r: number, stops: string[]) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function drawGold(ctx: Ctx, x: number, y: number, r: number, id: number) {
  blobPath(ctx, x, y, r, id, 0.22);
  ctx.fillStyle = radial(ctx, x, y, r, ['#fff7b0', '#ffd83a', '#e0a800', '#a87400']);
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.06);
  ctx.strokeStyle = '#7a5600';
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.35, y - r * 0.35, r * 0.18, r * 0.1, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(ctx: Ctx, x: number, y: number, r: number, id: number) {
  blobPath(ctx, x, y, r, id + 50, 0.3);
  ctx.fillStyle = radial(ctx, x, y, r, ['#d4d4d8', '#9a9aa2', '#6c6c75']);
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.06);
  ctx.strokeStyle = '#4a4a52';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - r * 0.3, y - r * 0.1);
  ctx.lineTo(x, y + r * 0.1);
  ctx.lineTo(x + r * 0.3, y - r * 0.05);
  ctx.strokeStyle = 'rgba(60,60,66,0.6)';
  ctx.stroke();
}

/** Tia lấp lánh trên viên kim cương (vẽ mỗi khung hình, phần thân kim cương thì vẽ sẵn) */
export function drawSparkle(ctx: Ctx, x: number, y: number, r: number, t: number) {
  const s = (Math.sin(t / 250 + x) + 1) / 2;
  ctx.fillStyle = `rgba(255,255,255,${0.4 + s * 0.6})`;
  ctx.fillRect(x - 1, y - r * 1.5 - s * 3, 2, 7);
  ctx.fillRect(x - 3.5, y - r * 1.5 - s * 3 + 2.5, 7, 2);
}

function drawDiamond(ctx: Ctx, x: number, y: number, r: number, t: number | null) {
  ctx.beginPath();
  ctx.moveTo(x - r, y - r * 0.3);
  ctx.lineTo(x - r * 0.5, y - r * 0.8);
  ctx.lineTo(x + r * 0.5, y - r * 0.8);
  ctx.lineTo(x + r, y - r * 0.3);
  ctx.lineTo(x, y + r);
  ctx.closePath();
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, '#f2ffff');
  g.addColorStop(0.5, '#8fe3ff');
  g.addColorStop(1, '#3aa7d8');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#1f6f96';
  ctx.stroke();
  if (t !== null) drawSparkle(ctx, x, y, r, t);
}

function drawBag(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.15, r, r * 0.85, 0, 0, Math.PI * 2);
  ctx.fillStyle = radial(ctx, x, y, r, ['#ffe6b8', '#f2b866', '#c98a3a']);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#7d5220';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - r * 0.35, y - r * 0.7);
  ctx.lineTo(x, y - r * 1.1);
  ctx.lineTo(x + r * 0.35, y - r * 0.7);
  ctx.fillStyle = '#e8a752';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff6a00';
  ctx.font = `800 ${r * 1.3}px 'Baloo 2', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', x, y + r * 0.25);
}

function drawTnt(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = '#d7263d';
  ctx.strokeStyle = '#5a0b14';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - r * 0.85, y - r, r * 1.7, r * 2, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5a0b14';
  ctx.fillRect(x - r * 0.85, y - r * 0.55, r * 1.7, 3);
  ctx.fillRect(x - r * 0.85, y + r * 0.5, r * 1.7, 3);
  ctx.fillStyle = '#fff';
  ctx.font = `800 ${r * 0.62}px 'Baloo 2', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TNT', x, y + 1);
}

function drawBone(ctx: Ctx, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  ctx.fillStyle = '#f4efe2';
  ctx.strokeStyle = '#8b8170';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-r, -r * 0.18, r * 2, r * 0.36, 3);
  for (const [cx, cy] of [[-r, -0.2], [-r, 0.2], [r, -0.2], [r, 0.2]]) {
    ctx.moveTo(cx + r * 0.25, cy * r);
    ctx.arc(cx, cy * r, r * 0.25, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawSkull(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = '#f4efe2';
  ctx.strokeStyle = '#8b8170';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y - r * 0.15, r * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(x - r * 0.45, y + r * 0.45, r * 0.9, r * 0.4);
  ctx.fillStyle = '#3b332a';
  ctx.beginPath();
  ctx.arc(x - r * 0.33, y - r * 0.15, r * 0.22, 0, Math.PI * 2);
  ctx.arc(x + r * 0.33, y - r * 0.15, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

/** t = null: không vẽ tia lấp lánh (dùng khi vẽ sẵn vào lớp nền) */
/** Chuột chũi (dir: hướng mặt), moleGem thì ngậm kim cương */
export function drawMole(ctx: Ctx, x: number, y: number, r: number, dir: 1 | -1, gem: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.fillStyle = '#7a5a45';
  ctx.strokeStyle = '#3b2a1e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 2, r * 1.15, r * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2a7b5';
  ctx.beginPath();
  ctx.arc(r * 1.1, 0, r * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(r * 0.6, -r * 0.3, r * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4efe2';
  for (const fx of [-0.6, 0.5]) ctx.fillRect(fx * r - 3, r * 0.7, 6, 4);
  if (gem) drawDiamond(ctx, r * 1.25, r * 0.45, r * 0.45, null);
  ctx.restore();
}

/** Vàng siêu to: cục vàng + nhãn "cần 2 người" */
function drawMega(ctx: Ctx, x: number, y: number, r: number, id: number) {
  drawGold(ctx, x, y, r, id);
  ctx.font = `800 ${Math.round(r * 0.42)}px 'Baloo 2', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#7a5600';
  ctx.strokeText('🤝×2', x, y + r * 0.15);
  ctx.fillStyle = '#fff';
  ctx.fillText('🤝×2', x, y + r * 0.15);
}

export function drawItem(ctx: Ctx, kind: ItemKind, x: number, y: number, r: number, id: number, t: number | null) {
  switch (kind) {
    case 'mole':
    case 'moleGem':
      return drawMole(ctx, x, y, r, 1, kind === 'moleGem');
    case 'goldMega':
      return drawMega(ctx, x, y, r, id);
    case 'rockS':
    case 'rockL':
      return drawRock(ctx, x, y, r, id);
    case 'diamond':
      return drawDiamond(ctx, x, y, r, t);
    case 'bag':
      return drawBag(ctx, x, y, r);
    case 'tnt':
      return drawTnt(ctx, x, y, r);
    case 'bone':
      return drawBone(ctx, x, y, r);
    case 'skull':
      return drawSkull(ctx, x, y, r);
    default:
      return drawGold(ctx, x, y, r, id);
  }
}

const BEAR_COLORS: Record<Hero, { body: string; line: string; muzzle: string }> = {
  bubu: { body: '#ffffff', line: '#2b2b2b', muzzle: '#ffffff' },
  dudu: { body: '#b07a46', line: '#3b2412', muzzle: '#f1d7b5' },
};

function circle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/** Gấu vẽ bằng code: (x, y) là điểm giữa chân, h là chiều cao */
export function drawBear(ctx: Ctx, hero: Hero, x: number, y: number, h: number) {
  const c = BEAR_COLORS[hero];
  const u = h / 100;
  ctx.fillStyle = c.body;
  ctx.strokeStyle = c.line;
  ctx.lineWidth = 2.5 * u;
  ctx.beginPath();
  ctx.ellipse(x, y - 25 * u, 26 * u, 25 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  circle(ctx, x - 22 * u, y - 88 * u, 10 * u);
  circle(ctx, x + 22 * u, y - 88 * u, 10 * u);
  circle(ctx, x, y - 66 * u, 30 * u);
  ctx.fillStyle = c.muzzle;
  ctx.beginPath();
  ctx.ellipse(x, y - 57 * u, 11 * u, 8 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.line;
  circle(ctx, x - 11 * u, y - 70 * u, 3 * u);
  circle(ctx, x + 11 * u, y - 70 * u, 3 * u);
  circle(ctx, x, y - 60 * u, 3 * u);
  ctx.fillStyle = 'rgba(255,120,150,0.55)';
  ctx.beginPath();
  ctx.arc(x - 20 * u, y - 59 * u, 5 * u, 0, Math.PI * 2);
  ctx.arc(x + 20 * u, y - 59 * u, 5 * u, 0, Math.PI * 2);
  ctx.fill();
}
