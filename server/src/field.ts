// Sinh bãi đào mỗi màn, mục tiêu tiền, cửa hàng, phần thưởng — thuần TypeScript, dễ test
import { ITEMS, SHOP, SHOP_KEYS, isRock, isValuable } from '../../shared/items';
import { WORLD } from '../../shared/physics';
import {
  GAME, type Buffs, type ItemKind, type ItemMove, type ItemView, type QuestKind, type QuestView, type ShopOffer, type Special,
} from '../../shared/protocol';

export type Rng = () => number;

/** Màn 1 phải đào được bấy nhiêu phần giá trị bãi; mỗi màn sau thêm 2%, tối đa 75% */
const ratioFor = (level: number) => Math.min(0.75, 0.42 + 0.02 * (level - 1));

/** Giá trị bãi dùng để tính mục tiêu: không tính túi bí ẩn (hên xui) và vàng siêu to (phần thưởng thêm) */
const baseValue = (items: ItemView[]) =>
  items.reduce((s, it) => s + (it.kind === 'bag' || it.kind === 'goldMega' ? 0 : ITEMS[it.kind].value), 0);

/** Hợp sức: số tiền phải đào thêm trong màn — tính theo chính bãi đào nên màn nào cũng vừa sức nhưng không dư dả */
export function gainFor(level: number, items: ItemView[]): number {
  return Math.round((baseValue(items) * ratioFor(level)) / 10) * 10;
}

export function levelTimeFor(level: number, special: Special | null): number {
  if (special === 'treasure') return GAME.treasureTime;
  return Math.max(GAME.minLevelTime, GAME.levelTime - (level - 1) * 1000);
}

/** Mỗi 5 màn có 1 màn đặc biệt. Màn đêm tối cần nói chuyện chỉ đường nên chỉ có khi bật chế độ đó. */
export function specialFor(level: number, teamwork: boolean): Special | null {
  if (level % 5 !== 0) return null;
  const list: Special[] = teamwork ? ['treasure', 'wind', 'night', 'quake'] : ['treasure', 'wind', 'quake'];
  return list[(level / 5 - 1) % list.length];
}

const randInt = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

/** Độ sâu tối thiểu của từng loại: món giá trị nằm sâu hơn */
const MIN_DEPTH: Record<ItemKind, number> = {
  goldS: 175, goldM: 220, goldL: 320, goldXL: 420,
  rockS: 175, rockL: 220, diamond: 360, bag: 190, tnt: 240, bone: 200, skull: 260,
  mole: 250, moleGem: 330, goldMega: 430,
};

/** Màn càng cao, vàng / kim cương nằm càng sâu (kéo lâu hơn) */
function minDepth(kind: ItemKind, level: number): number {
  const deeper = isValuable(kind) && kind !== 'goldMega' ? Math.min(100, (level - 1) * 5) : 0;
  return MIN_DEPTH[kind] + deeper;
}

function countsFor(level: number, rng: Rng): [ItemKind, number][] {
  const deep = level >= 2 ? 1 : 0;
  return [
    ['goldXL', level >= 3 ? 1 + (level >= 6 ? 1 : 0) : 0],
    ['goldL', 1 + deep + (level >= 5 ? 1 : 0)],
    ['rockL', 2 + Math.min(6, Math.floor(level / 2))],
    ['goldM', randInt(rng, 3, 4)],
    ['diamond', deep * Math.min(3, 1 + Math.floor(level / 3))],
    ['tnt', deep + (level >= 4 ? 1 : 0) + (level >= 10 ? 1 : 0)],
    ['rockS', randInt(rng, 2, 4) + Math.min(3, Math.floor(level / 4))],
    ['bag', randInt(rng, 1, 2)],
    ['goldS', randInt(rng, 4, 6)],
    ['skull', rng() < 0.5 ? 1 : 0],
    ['bone', randInt(rng, 0, 2)],
    ['mole', level >= 2 ? 1 + (level >= 6 ? 1 : 0) : 0],
    ['moleGem', level >= 4 ? 1 + (level >= 12 ? 1 : 0) : 0],
  ];
}

/** Màn kho báu: toàn kim cương, ít giờ */
function treasureCounts(rng: Rng): [ItemKind, number][] {
  return [['diamond', randInt(rng, 7, 9)], ['moleGem', 2], ['bag', 2], ['rockL', 3], ['tnt', 1]];
}

function overlaps(items: ItemView[], x: number, y: number, r: number): boolean {
  return items.some((it) => Math.hypot(it.x - x, it.y - y) < it.r + r + 10);
}

interface Spot {
  x: number;
  y: number;
}

/** Tìm chỗ trống cho 1 món (null nếu không tìm được) */
function findSpot(items: ItemView[], r: number, minY: number, rng: Rng, xRange?: [number, number]): Spot | null {
  const [lo, hi] = xRange ?? [r + 20, WORLD.w - r - 20];
  for (let tries = 0; tries < 80; tries++) {
    const x = lo + rng() * (hi - lo);
    const y = minY + rng() * (WORLD.h - 20 - r - minY);
    if (!overlaps(items, x, y, r)) return { x: Math.round(x), y: Math.round(y) };
  }
  return null;
}

const MOVING: Partial<Record<ItemKind, [number, number]>> = { mole: [85, 125], moleGem: [95, 140], bag: [35, 55] };

/** Chuột chũi luôn chạy; túi bí ẩn từ màn 3 thì có túi trôi chầm chậm */
function makeMove(kind: ItemKind, x: number, r: number, level: number, rng: Rng): ItemMove | null {
  const speed = MOVING[kind];
  const moves = kind !== 'bag' || (level >= 3 && rng() < 0.5);
  if (!speed || !moves) return null;
  const range = randInt(rng, 160, 320);
  const right = x + range < WORLD.w - r - 10;
  const to = right ? x + range : Math.max(r + 10, x - range);
  return { from: x, to, speed: randInt(rng, speed[0], speed[1]) + level * 2, at: 0 };
}

/** Thử đặt 1 món vào chỗ trống; trả về false nếu không tìm được chỗ */
function place(items: ItemView[], kind: ItemKind, level: number, rng: Rng, nextId: () => number): boolean {
  const r = ITEMS[kind].r;
  const xRange: [number, number] | undefined = kind === 'goldMega' ? [330, 670] : undefined;
  const spot = findSpot(items, r, minDepth(kind, level) + r, rng, xRange);
  if (!spot) return false;
  items.push({ id: nextId(), kind, ...spot, r, claimedBy: null, move: makeMove(kind, spot.x, r, level, rng) });
  return true;
}

const fieldValue = (items: ItemView[]) => items.reduce((s, it) => s + ITEMS[it.kind].value, 0);

/** Tổng giá trị tối thiểu của bãi đào */
export const minFieldValue = (level: number) => 900 + 250 * level;

export interface FieldOptions {
  special: Special | null;
  /** Có cục vàng siêu to cần 2 móc (Hợp sức + bật chế độ có nói chuyện, từ màn 3) */
  mega: boolean;
}

export function generateField(level: number, rng: Rng, opts: FieldOptions = { special: null, mega: false }): ItemView[] {
  const items: ItemView[] = [];
  let id = 0;
  const nextId = () => ++id;
  if (opts.mega && level >= 3 && opts.special !== 'treasure') place(items, 'goldMega', level, rng, nextId);
  const counts = opts.special === 'treasure' ? treasureCounts(rng) : countsFor(level, rng);
  for (const [kind, n] of counts) {
    for (let i = 0; i < n; i++) place(items, kind, level, rng, nextId);
  }
  for (let guard = 0; guard < 12 && fieldValue(items) < minFieldValue(level); guard++) {
    place(items, guard % 2 ? 'goldL' : 'goldM', level, rng, nextId);
  }
  return items;
}

/** Động đất: các món chưa bị móc giữ đổi sang chỗ khác */
export function relocate(items: ItemView[], rng: Rng): ItemView[] {
  const out = items.filter((it) => it.claimedBy);
  for (const it of items.filter((x) => !x.claimedBy)) {
    const spot = findSpot(out, it.r, MIN_DEPTH[it.kind] + it.r, rng);
    out.push(spot ? shifted(it, spot) : it);
  }
  return out;
}

function shifted(it: ItemView, spot: Spot): ItemView {
  if (!it.move) return { ...it, ...spot };
  const span = it.move.to - it.move.from;
  const lo = it.r + 10 - Math.min(0, span);
  const hi = WORLD.w - it.r - 10 - Math.max(0, span);
  const from = Math.min(Math.max(spot.x, lo), hi);
  return { ...it, ...spot, x: from, move: { ...it.move, from, to: from + span } };
}

// ───────────────────────── Nhiệm vụ phụ ─────────────────────────

const countOf = (items: ItemView[], kinds: ItemKind[]) => items.filter((it) => kinds.includes(it.kind)).length;

export const QUEST_KINDS: Record<Exclude<QuestKind, 'noRock'>, ItemKind[]> = {
  diamonds: ['diamond', 'moleGem'],
  bigGold: ['goldL', 'goldXL', 'goldMega'],
};

/** Nhiệm vụ phụ cho màn (Hợp sức): thưởng thêm ~25% mục tiêu */
export function questFor(items: ItemView[], gain: number, rng: Rng): QuestView {
  const reward = Math.max(50, Math.round((gain * 0.25) / 10) * 10);
  const options: QuestView[] = [{ kind: 'noRock', goal: 0, progress: 0, failed: false, reward }];
  const gems = countOf(items, QUEST_KINDS.diamonds);
  const big = countOf(items, QUEST_KINDS.bigGold);
  if (gems >= 2) options.push({ kind: 'diamonds', goal: Math.min(4, gems - 1), progress: 0, failed: false, reward });
  if (big >= 2) options.push({ kind: 'bigGold', goal: Math.min(3, big - 1), progress: 0, failed: false, reward });
  return options[Math.floor(rng() * options.length)];
}

export const questDone = (q: QuestView) => (q.kind === 'noRock' ? !q.failed : q.progress >= q.goal);

export function shopOffer(level: number, rng: Rng): ShopOffer[] {
  const keys = [...SHOP_KEYS].sort(() => rng() - 0.5).slice(0, rng() < 0.4 ? 4 : 3);
  const scale = 1 + 0.12 * (level - 1);
  return keys
    .map((key) => {
      const [min, max] = SHOP[key].price;
      return { key, price: Math.round((min + rng() * (max - min)) * scale) };
    })
    .sort((a, b) => SHOP_KEYS.indexOf(a.key) - SHOP_KEYS.indexOf(b.key));
}

export interface Prize {
  money: number;
  dynamite: number;
  strength: boolean;
  note: string | null;
}

const cash = (money: number, note: string | null = null): Prize => ({ money, dynamite: 0, strength: false, note });

function bagPrize(clover: boolean, rng: Rng): Prize {
  const roll = rng();
  if (roll < 0.1) return { ...cash(0, '🧨 +1 thuốc nổ'), dynamite: 1 };
  if (roll < 0.18) return { ...cash(0, '💪 Khoẻ như voi!'), strength: true };
  const money = clover ? randInt(rng, 200, 800) : randInt(rng, 20, 320);
  return cash(Math.round(money / 5) * 5);
}

function valueMultiplier(kind: ItemKind, buffs: Buffs): number {
  if (isRock(kind) && buffs.book) return 3;
  if ((kind === 'diamond' || kind === 'moleGem') && buffs.polish) return 1.5;
  return 1;
}

export function prizeFor(kind: ItemKind, buffs: Buffs, rng: Rng): Prize {
  if (kind === 'bag') return bagPrize(buffs.clover, rng);
  return cash(Math.round(ITEMS[kind].value * valueMultiplier(kind, buffs)));
}

/** Bộ sinh số ngẫu nhiên có seed (mulberry32) — dùng cho test */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
