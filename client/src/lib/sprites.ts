// Ảnh Bubu / Dudu lấy từ thư mục dao-vang/bubu và dao-vang/dudu (Vite gom vào lúc chạy / build).
// Ảnh JPG nền trắng (hoặc nền một màu) được tự xoá nền bằng cách loang từ mép ảnh vào.
import type { Hero } from '../../../shared/protocol';

const bubuFiles = import.meta.glob<string>('../../../bubu/*.{png,PNG,jpg,JPG,jpeg,JPEG,webp,WEBP,gif,GIF,avif}', {
  eager: true, query: '?url', import: 'default',
});
const duduFiles = import.meta.glob<string>('../../../dudu/*.{png,PNG,jpg,JPG,jpeg,JPEG,webp,WEBP,gif,GIF,avif}', {
  eager: true, query: '?url', import: 'default',
});

const byName = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });
const urlsOf = (files: Record<string, string>) => Object.keys(files).sort(byName).map((k) => files[k]);

const URLS: Record<Hero, string[]> = { bubu: urlsOf(bubuFiles), dudu: urlsOf(duduFiles) };

const MAX_SIDE = 360;
const BG_TOLERANCE = 60;
const ALPHA_MIN = 24;
/** Độ sáng tối đa của nét viền */
const DARK_MAX = 110;
/** Mẩu rời nhỏ hơn tỉ lệ này so với mảng lớn nhất thì bỏ */
const SPECK_RATIO = 0.04;
/** Mảng nét đậm nhỏ hơn tỉ lệ này so với nét viền lớn nhất thì không tính là viền nhân vật */
const OUTLINE_RATIO = 0.2;

/** Ảnh đã xử lý của từng nhân vật (rỗng nếu chưa có ảnh → vẽ gấu bằng code) */
export const SPRITES: Record<Hero, HTMLCanvasElement[]> = { bubu: [], dudu: [] };

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function colorDist(d: Uint8ClampedArray, i: number, ref: number[]) {
  const p = i * 4;
  return Math.abs(d[p] - ref[0]) + Math.abs(d[p + 1] - ref[1]) + Math.abs(d[p + 2] - ref[2]);
}

const cornerIndexes = (w: number, h: number) => [0, w - 1, (h - 1) * w, h * w - 1];

/** Màu nền = màu của 1 góc mà ít nhất 3/4 góc giống nó. Nền nhiều màu → null (giữ nguyên ảnh). */
function backgroundColor(d: Uint8ClampedArray, w: number, h: number): number[] | null {
  const corners = cornerIndexes(w, h);
  for (const c of corners) {
    const ref = [d[c * 4], d[c * 4 + 1], d[c * 4 + 2]];
    if (corners.filter((i) => colorDist(d, i, ref) < BG_TOLERANCE).length >= 3) return ref;
  }
  return null;
}

function borderIndexes(w: number, h: number): number[] {
  const out: number[] = [];
  for (let x = 0; x < w; x++) out.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) out.push(y * w, y * w + w - 1);
  return out;
}

function pushNeighbors(stack: number[], i: number, w: number, h: number) {
  const x = i % w;
  if (x > 0) stack.push(i - 1);
  if (x < w - 1) stack.push(i + 1);
  if (i >= w) stack.push(i - w);
  if (i < w * (h - 1)) stack.push(i + w);
}

const isDark = (d: Uint8ClampedArray, i: number) => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11 < DARK_MAX;
const isOpaque = (d: Uint8ClampedArray, i: number) => d[i * 4 + 3] > ALPHA_MIN;

/** Đánh số 1 mảng điểm liền nhau (thoả `on`), trả về số điểm của mảng */
function fillComponent(on: (i: number) => boolean, w: number, h: number, start: number, id: number, label: Int32Array): number {
  const stack = [start];
  let n = 0;
  while (stack.length) {
    const i = stack.pop()!;
    if (label[i] || !on(i)) continue;
    label[i] = id;
    n++;
    pushNeighbors(stack, i, w, h);
  }
  return n;
}

/** Mặt nạ các điểm thuộc những mảng liền nhau có kích thước ≥ ratio × mảng lớn nhất */
function largeParts(on: (i: number) => boolean, w: number, h: number, ratio: number): Uint8Array {
  const label = new Int32Array(w * h);
  const sizes = [0];
  for (let i = 0; i < w * h; i++) {
    if (!label[i] && on(i)) sizes.push(fillComponent(on, w, h, i, sizes.length, label));
  }
  const min = sizes.reduce((a, b) => Math.max(a, b), 0) * ratio;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = Number(label[i] > 0 && sizes[label[i]] >= min);
  return mask;
}

/**
 * Điểm nằm giữa 2 nét viền chính cùng hàng và có nét viền chính phía trên cùng cột → coi là thân nhân vật, không xoá.
 * Nhờ vậy ảnh bị cắt ngang (thân trắng chạm mép dưới, không có viền đáy, nền gần trùng màu thân) vẫn giữ được thân.
 * Chỉ dùng nét viền chính (mảng nét đậm lớn), bỏ qua các vạch nhỏ rời rạc như vạch "rung" bên cạnh nhân vật.
 */
function enclosedMask(d: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const outline = largeParts((i) => isDark(d, i), w, h, OUTLINE_RATIO);
  const rowFirst = new Int32Array(h).fill(w);
  const rowLast = new Int32Array(h).fill(-1);
  const colFirst = new Int32Array(w).fill(h);
  for (let i = 0; i < w * h; i++) {
    if (!outline[i]) continue;
    const x = i % w;
    const y = Math.floor(i / w);
    rowFirst[y] = Math.min(rowFirst[y], x);
    rowLast[y] = Math.max(rowLast[y], x);
    colFirst[x] = Math.min(colFirst[x], y);
  }
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const y = Math.floor(i / w);
    mask[i] = Number(x > rowFirst[y] && x < rowLast[y] && y > colFirst[x]);
  }
  return mask;
}

/** Loang từ mép ảnh vào, xoá các điểm gần màu nền (trừ vùng được bảo vệ bởi viền nhân vật) */
function floodBackground(d: Uint8ClampedArray, w: number, h: number, ref: number[]) {
  const keep = enclosedMask(d, w, h);
  const seen = new Uint8Array(w * h);
  const stack = borderIndexes(w, h);
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i]) continue;
    seen[i] = 1;
    if (keep[i] || colorDist(d, i, ref) >= BG_TOLERANCE) continue;
    d[i * 4 + 3] = 0;
    pushNeighbors(stack, i, w, h);
  }
}

/** Xoá các mẩu rời nhỏ (chữ ký, số, vạch hiệu ứng) để khung ảnh ôm sát nhân vật */
function dropSpecks(d: Uint8ClampedArray, w: number, h: number) {
  const keep = largeParts((i) => isOpaque(d, i), w, h, SPECK_RATIO);
  for (let i = 0; i < w * h; i++) {
    if (!keep[i]) d[i * 4 + 3] = 0;
  }
}

/**
 * Xoá nền. Trả về false nếu ảnh không dùng được: nền là cảnh vật nhiều màu (4 góc khác màu nhau)
 * → không tách được nhân vật, ảnh sẽ bị bỏ qua thay vì hiện thành ô vuông.
 */
function removeBackground(d: Uint8ClampedArray, w: number, h: number): boolean {
  if (cornerIndexes(w, h).some((i) => d[i * 4 + 3] < 250)) return true; // PNG đã trong suốt sẵn
  const ref = backgroundColor(d, w, h);
  if (!ref) return false;
  floodBackground(d, w, h, ref);
  dropSpecks(d, w, h);
  return true;
}

interface Box { x: number; y: number; w: number; h: number }

function growBox(box: { minX: number; minY: number; maxX: number; maxY: number }, x: number, y: number) {
  box.minX = Math.min(box.minX, x);
  box.maxX = Math.max(box.maxX, x);
  box.minY = Math.min(box.minY, y);
  box.maxY = Math.max(box.maxY, y);
}

/** Khung bao phần có hình (bỏ viền trong suốt) */
function opaqueBox(d: Uint8ClampedArray, w: number, h: number): Box {
  const box = { minX: w, minY: h, maxX: -1, maxY: -1 };
  for (let i = 0; i < w * h; i++) {
    if (d[i * 4 + 3] > ALPHA_MIN) growBox(box, i % w, Math.floor(i / w));
  }
  if (box.maxX < 0) return { x: 0, y: 0, w, h };
  return { x: box.minX, y: box.minY, w: box.maxX - box.minX + 1, h: box.maxY - box.minY + 1 };
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

async function loadSprite(url: string): Promise<HTMLCanvasElement | null> {
  const img = await loadImage(url);
  if (!img) return null;
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const full = makeCanvas(w, h);
  const fctx = full.getContext('2d', { willReadFrequently: true })!;
  fctx.drawImage(img, 0, 0, w, h);
  const data = fctx.getImageData(0, 0, w, h);
  if (!removeBackground(data.data, w, h)) {
    console.info('Bỏ qua ảnh vì không tách được nền:', url);
    return null;
  }
  fctx.putImageData(data, 0, 0);
  const box = opaqueBox(data.data, w, h);
  const out = makeCanvas(box.w, box.h);
  out.getContext('2d')!.drawImage(full, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  return out;
}

let loading: Promise<void> | null = null;

export function loadSprites(): Promise<void> {
  loading ??= Promise.all(
    (Object.keys(URLS) as Hero[]).map(async (hero) => {
      const list = await Promise.all(URLS[hero].map(loadSprite));
      SPRITES[hero] = list.filter((c): c is HTMLCanvasElement => !!c);
    }),
  ).then(() => undefined);
  return loading;
}

/** Ảnh nhân vật người chơi đã chọn (số thứ tự theo tên file; 2 máy cùng bản deploy thấy giống nhau) */
export function spriteFor(hero: Hero, skin: number): HTMLCanvasElement | null {
  const list = SPRITES[hero];
  if (!list.length) return null;
  return list[Math.max(0, skin) % list.length];
}

export const HERO_NAME: Record<Hero, string> = { bubu: 'Bubu', dudu: 'Dudu' };

const urlCache = new Map<HTMLCanvasElement, string>();
const toUrl = (c: HTMLCanvasElement) => {
  if (!urlCache.has(c)) urlCache.set(c, c.toDataURL());
  return urlCache.get(c)!;
};

/** Ảnh (đã xoá nền) để hiện trong phòng chờ */
export async function portraitUrl(hero: Hero, skin = 0): Promise<string | null> {
  await loadSprites();
  const sprite = spriteFor(hero, skin);
  return sprite ? toUrl(sprite) : null;
}

/** Tất cả ảnh của 1 nhân vật (để chọn trong phòng chờ) */
export async function allPortraitUrls(hero: Hero): Promise<string[]> {
  await loadSprites();
  return SPRITES[hero].map(toUrl);
}
