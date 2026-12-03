// Sinh bãi đào mỗi màn, mục tiêu tiền, cửa hàng, phần thưởng — thuần TypeScript, dễ test
import { ITEMS, SHOP, SHOP_KEYS, isRock } from '../../shared/items';
import { WORLD } from '../../shared/physics';
import type { Buffs, ItemKind, ItemView, ShopOffer } from '../../shared/protocol';

export type Rng = () => number;

/** Mục tiêu (cộng dồn) của chế độ Hợp sức — giống trò đào vàng kinh điển */
const TARGETS = [650, 1195, 2010, 3040, 4290, 5760, 7450, 9360, 11490, 13840];

export function targetFor(level: number): number {
  if (level <= TARGETS.length) return TARGETS[level - 1];
  return TARGETS[TARGETS.length - 1] + (level - TARGETS.length) * 2600;
}

const randInt = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

/** Độ sâu tối thiểu của từng loại: món giá trị nằm sâu hơn */
const MIN_DEPTH: Record<ItemKind, number> = {
  goldS: 175, goldM: 220, goldL: 320, goldXL: 420,
  rockS: 175, rockL: 220, diamond: 360, bag: 190, tnt: 240, bone: 200, skull: 260,
};

function countsFor(level: number, rng: Rng): [ItemKind, number][] {
  const deep = level >= 2 ? 1 : 0;
  return [
    ['goldXL', level >= 3 ? 1 + (level >= 6 ? 1 : 0) : 0],
    ['goldL', 1 + deep + (level >= 5 ? 1 : 0)],
    ['rockL', 2 + Math.min(3, Math.floor(level / 2))],
    ['goldM', randInt(rng, 3, 4)],
    ['diamond', deep * Math.min(3, 1 + Math.floor(level / 3))],
    ['tnt', deep + (level >= 4 ? 1 : 0)],
    ['rockS', randInt(rng, 2, 4)],
    ['bag', randInt(rng, 1, 2)],
    ['goldS', randInt(rng, 4, 6)],
    ['skull', rng() < 0.5 ? 1 : 0],
    ['bone', randInt(rng, 0, 2)],
  ];
}

function overlaps(items: ItemView[], x: number, y: number, r: number): boolean {
  return items.some((it) => Math.hypot(it.x - x, it.y - y) < it.r + r + 10);
}

/** Thử đặt 1 món vào chỗ trống; trả về false nếu không tìm được chỗ */
function place(items: ItemView[], kind: ItemKind, rng: Rng, nextId: () => number): boolean {
  const r = ITEMS[kind].r;
  const minY = MIN_DEPTH[kind] + r;
  for (let tries = 0; tries < 80; tries++) {
    const x = r + 20 + rng() * (WORLD.w - 2 * r - 40);
    const y = minY + rng() * (WORLD.h - 20 - r - minY);
    if (overlaps(items, x, y, r)) continue;
    items.push({ id: nextId(), kind, x: Math.round(x), y: Math.round(y), r, claimedBy: null });
    return true;
  }
  return false;
}

const fieldValue = (items: ItemView[]) => items.reduce((s, it) => s + ITEMS[it.kind].value, 0);

/** Tổng giá trị tối thiểu của bãi đào — đủ để 2 người qua màn nếu chơi tốt */
export const minFieldValue = (level: number) => 900 + 350 * level;

export function generateField(level: number, rng: Rng): ItemView[] {
  const items: ItemView[] = [];
  let id = 0;
  const nextId = () => ++id;
  for (const [kind, n] of countsFor(level, rng)) {
    for (let i = 0; i < n; i++) place(items, kind, rng, nextId);
  }
  for (let guard = 0; guard < 12 && fieldValue(items) < minFieldValue(level); guard++) {
    place(items, guard % 2 ? 'goldL' : 'goldM', rng, nextId);
  }
  return items;
}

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
  if (kind === 'diamond' && buffs.polish) return 1.5;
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
