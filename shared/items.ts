// Thông số các món dưới lòng đất và đồ trong cửa hàng
import type { ItemKind, ShopKey } from './protocol';

export interface ItemSpec {
  /** Bán kính va chạm (đơn vị thế giới) */
  r: number;
  /** Giá trị gốc ($) */
  value: number;
  /** Tốc độ kéo lên (đơn vị/giây) — càng nặng càng chậm */
  pull: number;
  name: string;
}

export const ITEMS: Record<ItemKind, ItemSpec> = {
  goldS: { r: 15, value: 50, pull: 520, name: 'Vàng nhỏ' },
  goldM: { r: 26, value: 100, pull: 330, name: 'Vàng vừa' },
  goldL: { r: 44, value: 250, pull: 170, name: 'Vàng to' },
  goldXL: { r: 66, value: 500, pull: 80, name: 'Vàng khổng lồ' },
  rockS: { r: 22, value: 11, pull: 250, name: 'Đá nhỏ' },
  rockL: { r: 40, value: 20, pull: 95, name: 'Đá to' },
  diamond: { r: 12, value: 600, pull: 560, name: 'Kim cương' },
  bag: { r: 22, value: 0, pull: 380, name: 'Túi bí ẩn' },
  tnt: { r: 22, value: 0, pull: 0, name: 'Thùng thuốc nổ' },
  bone: { r: 16, value: 7, pull: 460, name: 'Khúc xương' },
  skull: { r: 17, value: 20, pull: 430, name: 'Đầu lâu' },
  mole: { r: 18, value: 2, pull: 520, name: 'Chuột chũi' },
  moleGem: { r: 18, value: 602, pull: 520, name: 'Chuột chũi ngậm kim cương' },
  goldMega: { r: 72, value: 2000, pull: 70, name: 'Vàng siêu to' },
};

/** Món có giá trị (tính combo, không tính đá / xương / chuột rỗng) */
export const isValuable = (k: ItemKind) =>
  k.startsWith('gold') || k === 'diamond' || k === 'moleGem' || k === 'bag';

export const isRock = (k: ItemKind) => k === 'rockS' || k === 'rockL';

export interface ShopSpec {
  emoji: string;
  name: string;
  desc: string;
  /** Giá thấp nhất / cao nhất ở màn 1 (tăng dần theo màn) */
  price: [number, number];
}

export const SHOP: Record<ShopKey, ShopSpec> = {
  dynamite: { emoji: '🧨', name: 'Thuốc nổ', desc: 'Đang kéo món nặng? Bấm 🧨 (phím ↑) cho nổ tung, móc về ngay.', price: [10, 300] },
  strength: { emoji: '💪', name: 'Nước tăng lực', desc: 'Kéo nhanh hơn trong cả màn sau.', price: [80, 320] },
  clover: { emoji: '🍀', name: 'Cỏ bốn lá', desc: 'Túi bí ẩn ra nhiều tiền hơn ở màn sau.', price: [20, 150] },
  book: { emoji: '📕', name: 'Sách sưu tầm đá', desc: 'Đá đáng giá gấp 3 ở màn sau.', price: [10, 120] },
  polish: { emoji: '💎', name: 'Nước đánh bóng', desc: 'Kim cương đáng giá thêm 50% ở màn sau.', price: [100, 400] },
  curse: { emoji: '😈', name: 'Túi tham lam', desc: 'Màn sau tiền bạn đào được ×2, nhưng móc của bạn kéo chậm một nửa.', price: [60, 220] },
};

/** Túi tham lam: hệ số tiền và hệ số tốc độ kéo */
export const CURSE = { money: 2, pull: 0.5 } as const;

export const SHOP_KEYS = Object.keys(SHOP) as ShopKey[];

/** Hệ số kéo khi có nước tăng lực */
export const STRENGTH_MULT = 1.6;
