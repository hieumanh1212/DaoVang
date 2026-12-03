// Cơ chế móc câu: thả, móc trúng, kéo lên, thuốc nổ. Server tính trước thời điểm từng bước bằng hình học,
// client chỉ cần nội suy theo thời gian (shared/physics.ts) nên không phải gửi vị trí liên tục.
import { ITEMS, STRENGTH_MULT } from '../../shared/items';
import {
  CLAW, PIVOTS, TNT_RADIUS, clawLen, dirOf, firstHit, rayToWall, swingClaw, swingPhase, tipOf,
} from '../../shared/physics';
import type { Buffs, ClawView, Fx, Hero, ItemKind, ItemView } from '../../shared/protocol';

type Timer = ReturnType<typeof setTimeout>;

export interface Miner {
  id: string;
  hero: Hero;
  claw: ClawView;
  buffs: Buffs;
  dynamite: number;
  /** Món móc sẽ chạm tới (đang thả móc) */
  aim: number | null;
  clawTimer: Timer | null;
}

export interface MiningHooks {
  now(): number;
  /** Trạng thái thay đổi → gửi lại cho người chơi */
  changed(): void;
  fx(fx: Fx): void;
  /** Kéo được món lên tới nơi */
  award(miner: Miner, kind: ItemKind): void;
}

/** Pha dao động ban đầu: 2 móc lệch nhau nửa chu kỳ cho đẹp mắt */
export const START_PHASE: Record<Hero, number> = { bubu: 0, dudu: Math.PI };

export class Mining {
  items: ItemView[] = [];

  constructor(private hooks: MiningHooks) {}

  /** Bắt đầu màn mới: thay bãi đào, đưa móc về đung đưa */
  reset(items: ItemView[], miners: Miner[]) {
    this.stop(miners);
    this.items = items;
    const now = this.hooks.now();
    for (const m of miners) m.claw = swingClaw(now, START_PHASE[m.hero]);
  }

  /** Dừng mọi móc (hết giờ / rời phòng) */
  stop(miners: Miner[]) {
    for (const m of miners) {
      if (m.clawTimer) clearTimeout(m.clawTimer);
      m.clawTimer = null;
      m.aim = null;
      m.claw = swingClaw(this.hooks.now(), swingPhase(m.claw, this.hooks.now()));
    }
    for (const it of this.items) it.claimedBy = null;
  }

  /** Còn món nào đáng đào không (thùng thuốc nổ không tính) */
  get cleared(): boolean {
    return this.items.every((it) => it.kind === 'tnt');
  }

  /** Thả móc. `at` là giờ server lúc người chơi bấm (đã bù trễ mạng, có giới hạn). */
  fire(m: Miner, at: number): boolean {
    if (m.claw.state !== 'swing') return false;
    const t = this.fireTime(m, at);
    const phase = swingPhase(m.claw, t);
    const angle = CLAW.swingAmp * Math.sin(phase);
    const pivot = PIVOTS[m.hero];
    const dir = dirOf(angle);
    const wall = rayToWall(pivot, dir);
    const hit = firstHit(pivot, dir, this.items.filter((it) => !it.claimedBy), wall);
    if (hit) hit.item.claimedBy = m.id;
    m.aim = hit ? hit.item.id : null;
    const dist = hit ? hit.dist : wall;
    const endsAt = t + ((dist - CLAW.rest) / CLAW.extendSpeed) * 1000;
    m.claw = { state: 'extend', at: t, phase, angle, len: CLAW.rest, speed: CLAW.extendSpeed, endsAt, itemId: null };
    this.after(m, endsAt, () => this.reach(m));
    this.hooks.changed();
    return true;
  }

  private fireTime(m: Miner, at: number): number {
    const now = this.hooks.now();
    const asked = Number.isFinite(at) ? at : now;
    return Math.max(m.claw.at, now - CLAW.fireLag, Math.min(now, asked));
  }

  /** Cho nổ món đang kéo, móc về thật nhanh */
  dynamite(m: Miner): boolean {
    if (m.claw.state !== 'retract' || m.claw.itemId === null || m.dynamite <= 0) return false;
    const now = this.hooks.now();
    const len = clawLen(m.claw, now);
    const tip = tipOf(PIVOTS[m.hero], m.claw.angle, len);
    this.removeItem(m.claw.itemId);
    m.dynamite--;
    this.hooks.fx({ kind: 'boom', x: Math.round(tip.x), y: Math.round(tip.y), r: 70 });
    this.retract(m, len, CLAW.boomSpeed, null);
    return true;
  }

  /** Móc chạm tới món (hoặc chạm mép) */
  private reach(m: Miner) {
    const item = this.items.find((it) => it.id === m.aim);
    const len = clawLen(m.claw, m.claw.endsAt);
    m.aim = null;
    if (!item) return this.retract(m, len, CLAW.emptySpeed, null);
    if (item.kind === 'tnt') {
      this.explode(item);
      return this.retract(m, len, CLAW.emptySpeed, null);
    }
    const speed = ITEMS[item.kind].pull * (m.buffs.strength ? STRENGTH_MULT : 1);
    this.retract(m, len, speed, item.id);
  }

  private retract(m: Miner, len: number, speed: number, itemId: number | null) {
    const now = this.hooks.now();
    const endsAt = now + ((len - CLAW.rest) / speed) * 1000;
    m.claw = { ...m.claw, state: 'retract', at: now, len, speed: -speed, endsAt, itemId };
    this.after(m, endsAt, () => this.home(m));
    this.hooks.changed();
  }

  /** Móc về tới ròng rọc */
  private home(m: Miner) {
    m.clawTimer = null;
    const item = this.items.find((it) => it.id === m.claw.itemId);
    m.claw = swingClaw(this.hooks.now(), m.claw.phase);
    if (item) {
      this.removeItem(item.id);
      this.hooks.award(m, item.kind);
    }
    this.hooks.changed();
  }

  /** Thùng thuốc nổ: phá các món xung quanh (trừ món đang nằm trên móc người khác), nổ dây chuyền */
  private explode(tnt: ItemView) {
    const queue = [tnt];
    while (queue.length) {
      const bomb = queue.pop()!;
      this.removeItem(bomb.id);
      this.hooks.fx({ kind: 'boom', x: bomb.x, y: bomb.y, r: TNT_RADIUS });
      queue.push(...this.blast(bomb));
    }
  }

  /** Xoá các món trong tầm nổ, trả về các thùng thuốc nổ bị kích nổ theo */
  private blast(bomb: ItemView): ItemView[] {
    const hit = this.items.filter(
      (it) => !it.claimedBy && Math.hypot(it.x - bomb.x, it.y - bomb.y) <= TNT_RADIUS + it.r,
    );
    const chained = hit.filter((it) => it.kind === 'tnt');
    for (const it of hit) it.claimedBy = 'boom';
    for (const it of hit) if (it.kind !== 'tnt') this.removeItem(it.id);
    return chained;
  }

  private removeItem(id: number) {
    this.items = this.items.filter((it) => it.id !== id);
  }

  private after(m: Miner, at: number, fn: () => void) {
    if (m.clawTimer) clearTimeout(m.clawTimer);
    m.clawTimer = setTimeout(fn, Math.max(0, at - this.hooks.now()));
  }
}
