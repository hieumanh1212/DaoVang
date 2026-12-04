// Cơ chế móc câu: thả, móc trúng, kéo lên, thuốc nổ. Server tính trước thời điểm từng bước bằng hình học,
// client chỉ cần nội suy theo thời gian (shared/physics.ts) nên không phải gửi vị trí liên tục.
import { CURSE, ITEMS, STRENGTH_MULT } from '../../shared/items';
import {
  CLAW, PIVOTS, TNT_RADIUS, clawLen, dirOf, firstHit, itemX, rayToWall, sweepHit, swingAngle, swingClaw, swingPhase, tipOf,
} from '../../shared/physics';
import { GAME, type Buffs, type ClawView, type Fx, type Hero, type ItemKind, type ItemView } from '../../shared/protocol';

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
  /** Móc vừa chạm vào món (bắt đầu kéo lên) */
  latch(miner: Miner, item: ItemView): void;
  /** Kéo được món lên tới nơi. crew: những người cùng kéo (vàng siêu to: cả 2 người) */
  award(crew: Miner[], item: ItemView): void;
}

/** Pha dao động ban đầu: 2 móc lệch nhau nửa chu kỳ cho đẹp mắt */
export const START_PHASE: Record<Hero, number> = { bubu: 0, dudu: Math.PI };

/** Móc đang giữ cục vàng siêu to, chờ móc thứ hai */
interface MegaWait {
  miner: Miner;
  itemId: number;
}

export class Mining {
  items: ItemView[] = [];
  /** Màn gió: móc đung đưa nhanh, không đều */
  wind = false;
  private miners: Miner[] = [];
  private waiting: MegaWait | null = null;

  constructor(private hooks: MiningHooks) {}

  /** Bắt đầu màn mới: thay bãi đào, đưa móc về đung đưa, các món di chuyển bắt đầu chạy */
  reset(items: ItemView[], miners: Miner[], wind = false) {
    this.stop(miners);
    this.items = items;
    this.miners = miners;
    this.wind = wind;
    const now = this.hooks.now();
    for (const it of items) if (it.move) it.move = { ...it.move, at: now };
    for (const m of miners) m.claw = swingClaw(now, START_PHASE[m.hero], wind);
  }

  /** Dừng mọi móc (hết giờ / rời phòng) */
  stop(miners: Miner[]) {
    const now = this.hooks.now();
    for (const m of miners) {
      if (m.clawTimer) clearTimeout(m.clawTimer);
      m.clawTimer = null;
      m.aim = null;
      m.claw = swingClaw(now, swingPhase(m.claw, now), this.wind);
    }
    this.waiting = null;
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
    const angle = swingAngle(phase, m.claw.wind);
    const pivot = PIVOTS[m.hero];
    const hit = this.aimAt(m, angle, t);
    if (hit && !hit.item.claimedBy) hit.item.claimedBy = m.id;
    m.aim = hit ? hit.item.id : null;
    const dist = hit ? hit.dist : rayToWall(pivot, dirOf(angle));
    const endsAt = t + ((dist - CLAW.rest) / CLAW.extendSpeed) * 1000;
    m.claw = { state: 'extend', at: t, phase, angle, len: CLAW.rest, speed: CLAW.extendSpeed, endsAt, itemId: null, wind: m.claw.wind };
    this.after(m, endsAt, () => this.reach(m));
    this.hooks.changed();
    return true;
  }

  private fireTime(m: Miner, at: number): number {
    const now = this.hooks.now();
    const asked = Number.isFinite(at) ? at : now;
    return Math.max(m.claw.at, now - CLAW.fireLag, Math.min(now, asked));
  }

  /** Món đầu tiên móc chạm tới: món nằm yên tính bằng tia, món đang chạy thì mô phỏng từng bước */
  private aimAt(m: Miner, angle: number, t: number) {
    const pivot = PIVOTS[m.hero];
    const dir = dirOf(angle);
    const wall = rayToWall(pivot, dir);
    const free = this.items.filter((it) => this.canAim(m, it));
    const still = firstHit(pivot, dir, free.filter((it) => !it.move), wall);
    const moving = sweepHit(pivot, dir, free.filter((it) => it.move), t, still ? still.dist : wall);
    return moving ?? still;
  }

  /** Món đã có móc nhắm thì thôi — trừ vàng siêu to (cần móc thứ hai) */
  private canAim(m: Miner, it: ItemView): boolean {
    if (!it.claimedBy) return true;
    return it.kind === 'goldMega' && it.claimedBy !== m.id && it.claimedBy !== 'boom';
  }

  /** Cho nổ món đang kéo, móc về thật nhanh (vàng siêu to thì không nổ được) */
  dynamite(m: Miner): boolean {
    if (m.claw.state !== 'retract' || m.claw.itemId === null || m.dynamite <= 0) return false;
    if (this.items.find((it) => it.id === m.claw.itemId)?.kind === 'goldMega') return false;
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
    if (item.move) this.freeze(item);
    if (item.kind === 'tnt') {
      this.explode(item);
      return this.retract(m, len, CLAW.emptySpeed, null);
    }
    if (item.kind === 'goldMega') return this.reachMega(m, item, len);
    this.hooks.latch(m, item);
    this.retract(m, len, this.pullSpeed(m, item.kind), item.id);
  }

  /** Món đang chạy bị móc trúng thì đứng lại ở chỗ đó */
  private freeze(item: ItemView) {
    item.x = Math.round(itemX(item, this.hooks.now()));
    item.move = null;
  }

  private pullSpeed(m: Miner, kind: ItemKind): number {
    const strong = m.buffs.strength ? STRENGTH_MULT : 1;
    const greedy = m.buffs.curse ? CURSE.pull : 1;
    return ITEMS[kind].pull * strong * greedy;
  }

  // ───────────────────────── Vàng siêu to: cần 2 móc ─────────────────────────

  private reachMega(m: Miner, item: ItemView, len: number) {
    const w = this.waiting;
    if (w && w.itemId === item.id && w.miner !== m) return this.liftMega([w.miner, m], item, [w.miner.claw.len, len]);
    this.waiting = { miner: m, itemId: item.id };
    const now = this.hooks.now();
    const endsAt = now + GAME.megaWait;
    m.claw = { ...m.claw, state: 'hold', at: now, len, speed: 0, endsAt, itemId: null };
    this.hooks.fx({ kind: 'banner', text: '🤝 Vàng siêu to! Cần thêm 1 móc nữa!', color: '#d98a00' });
    this.after(m, endsAt, () => this.megaSlip(m, item));
    this.hooks.changed();
  }

  /** Chờ mãi không có móc thứ hai → tuột */
  private megaSlip(m: Miner, item: ItemView) {
    this.waiting = null;
    const next = this.miners.find((x) => x !== m && x.aim === item.id);
    item.claimedBy = next ? next.id : null;
    this.hooks.fx({ kind: 'banner', text: '😵 Nặng quá, tuột mất rồi!', color: '#c0392b' });
    this.retract(m, m.claw.len, CLAW.emptySpeed, null);
  }

  /** Hai móc cùng kéo: cả hai về tới nơi cùng lúc */
  private liftMega(crew: Miner[], item: ItemView, lens: number[]) {
    this.waiting = null;
    const pull = Math.min(...crew.map((x) => this.pullSpeed(x, 'goldMega')));
    const seconds = (Math.max(...lens) - CLAW.rest) / pull;
    crew.forEach((x, i) => this.retract(x, lens[i], Math.max(1, (lens[i] - CLAW.rest) / seconds), item.id));
    this.hooks.fx({ kind: 'banner', text: '💪 Hai người cùng kéo!', color: '#14a03c' });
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
    const crew = item ? this.miners.filter((x) => x.claw.state === 'retract' && x.claw.itemId === item.id) : [];
    m.claw = swingClaw(this.hooks.now(), m.claw.phase, this.wind);
    if (item) {
      this.removeItem(item.id);
      this.hooks.award(crew.length ? crew : [m], item);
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

  /** Xoá các món trong tầm nổ (vàng siêu to không vỡ), trả về các thùng thuốc nổ bị kích nổ theo */
  private blast(bomb: ItemView): ItemView[] {
    const now = this.hooks.now();
    const hit = this.items.filter(
      (it) => !it.claimedBy && it.kind !== 'goldMega' && Math.hypot(itemX(it, now) - bomb.x, it.y - bomb.y) <= TNT_RADIUS + it.r,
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
