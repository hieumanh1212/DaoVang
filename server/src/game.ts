// Logic phòng chơi Đào Vàng — thuần TypeScript, không phụ thuộc Cloudflare để dễ test.
import { CURSE, SHOP, isRock, isValuable } from '../../shared/items';
import { swingClaw } from '../../shared/physics';
import {
  GAME,
  HEROES,
  JOIN_ORDER,
  MAX_SKIN,
  LIMITS,
  REACTIONS,
  type Buffs,
  type ClientMsg,
  type ErrorCode,
  type Hero,
  type ItemKind,
  type ItemView,
  type Mode,
  type Phase,
  type PlayerView,
  type QuestView,
  type RoomView,
  type ServerMsg,
  type ShopKey,
  type ShopOffer,
  type Special,
} from '../../shared/protocol';
import {
  QUEST_KINDS, gainFor, generateField, levelTimeFor, prizeFor, questDone, questFor, relocate, shopOffer, specialFor,
  type Prize, type Rng,
} from './field';
import { Mining, START_PHASE, type Miner } from './mining';

export interface Transport {
  /** Gửi tin cho 1 người chơi (bỏ qua nếu đang mất kết nối) */
  send(playerId: string, msg: ServerMsg): void;
}

type Timer = ReturnType<typeof setTimeout>;

interface Player extends Miner {
  name: string;
  connected: boolean;
  money: number;
  levelGain: number;
  /** Đồ mua ở cửa hàng, có tác dụng từ màn sau */
  nextBuffs: Buffs;
  bought: ShopKey[];
  ready: boolean;
  skin: number;
  leaveTimer: Timer | null;
  /** Món giá trị vừa móc trúng gần nhất (tính combo) */
  lastLatch: { at: number; id: number } | null;
  lastReact: number;
  msgWindowStart: number;
  msgCount: number;
}

const MSG_PER_SECOND = 25;
const MODES: Mode[] = ['coop', 'versus'];

const noBuffs = (): Buffs => ({ strength: false, clover: false, book: false, polish: false, curse: false });
const cleanName = (raw: unknown) => String(raw ?? '').trim().slice(0, LIMITS.nameLength) || 'Người chơi';

export class Game {
  readonly code: string;
  private created = false;
  private hostId: string | null = null;
  private players = new Map<string, Player>();
  private mode: Mode = 'coop';
  private phase: Phase = 'lobby';
  private level = 0;
  private teamMoney = 0;
  private shop: ShopOffer[] | null = null;
  private passed: boolean | null = null;
  private endsAt = 0;
  private timer: Timer | null = null;
  private quakeTimer: Timer | null = null;
  /** Bật các tính năng cần nói chuyện (vàng siêu to cần 2 móc, màn đêm tối) */
  private teamwork = false;
  private special: Special | null = null;
  private quest: QuestView | null = null;
  /** Hợp sức: túi chung phải đạt bao nhiêu khi hết màn */
  private levelTarget = 0;
  /** Các món được tính combo */
  private combo = new Set<number>();
  private mining: Mining;

  constructor(
    code: string,
    private transport: Transport,
    private rng: Rng = Math.random,
    private clock: () => number = Date.now,
  ) {
    this.code = code;
    this.mining = new Mining({
      now: () => this.clock(),
      changed: () => this.onMiningChange(),
      fx: (fx) => this.broadcast({ t: 'fx', fx }),
      latch: (m, item) => this.onLatch(m as Player, item),
      award: (crew, item) => this.award(crew as Player[], item),
    });
  }

  get isEmpty() {
    return this.players.size === 0;
  }

  private get miners(): Player[] {
    return [...this.players.values()];
  }

  // ───────────────────────── Kết nối ─────────────────────────

  /** Người chơi gửi 'hello'. Trả về false nếu bị từ chối. */
  join(id: string, rawName: string, create: boolean): boolean {
    if (!this.admit(id, create)) return false;
    const name = cleanName(rawName);
    const existing = this.players.get(id);
    if (existing) this.reconnect(existing, name);
    else this.addPlayer(id, name);
    this.hostId ??= id;
    this.transport.send(id, { t: 'welcome', you: id, room: this.view() });
    this.broadcastRoom();
    return true;
  }

  private admit(id: string, create: boolean): boolean {
    if (this.players.has(id)) return true;
    if (!this.created) {
      if (!create) return this.reject(id, 'not_found', 'Phòng không tồn tại hoặc đã đóng.');
      this.created = true;
    }
    if (this.players.size >= LIMITS.maxPlayers) return this.reject(id, 'full', 'Phòng đã đủ 2 người chơi.');
    return true;
  }

  private reject(id: string, code: ErrorCode, message: string): false {
    this.transport.send(id, { t: 'error', code, message });
    return false;
  }

  private reconnect(p: Player, name: string) {
    if (p.leaveTimer) clearTimeout(p.leaveTimer);
    p.leaveTimer = null;
    if (!p.connected) this.notifyOthers(p.id, `${name} đã quay lại 🙌`);
    p.connected = true;
    p.name = name;
  }

  private addPlayer(id: string, name: string) {
    const taken = new Set(this.miners.map((p) => p.hero));
    const hero = JOIN_ORDER.find((h) => !taken.has(h)) ?? 'dudu';
    this.players.set(id, {
      id, name, hero, connected: true, money: 0, levelGain: 0, dynamite: 0,
      buffs: noBuffs(), nextBuffs: noBuffs(), bought: [], ready: false, skin: 0,
      claw: swingClaw(this.clock(), START_PHASE[hero]), aim: null, clawTimer: null,
      leaveTimer: null, lastLatch: null, lastReact: 0, msgWindowStart: 0, msgCount: 0,
    });
    this.notifyOthers(id, `${name} đã vào phòng 👋`);
  }

  /** Socket đóng. Giữ chỗ một lúc để người chơi có thể kết nối lại. */
  disconnect(id: string) {
    const p = this.players.get(id);
    if (!p?.connected) return;
    p.connected = false;
    p.leaveTimer = setTimeout(() => this.remove(id), LIMITS.reconnectGrace);
    this.notifyOthers(id, `${p.name} mất kết nối…`);
    this.broadcastRoom();
  }

  remove(id: string) {
    const p = this.players.get(id);
    if (!p) return;
    if (p.leaveTimer) clearTimeout(p.leaveTimer);
    if (p.clawTimer) clearTimeout(p.clawTimer);
    this.players.delete(id);
    if (this.players.size === 0) {
      this.reset();
      return;
    }
    this.notifyOthers(id, `${p.name} đã rời phòng`);
    if (this.hostId === id) this.hostId = this.miners[0].id;
    if (this.phase !== 'lobby' && this.phase !== 'gameOver') this.toLobby();
    this.broadcastRoom();
  }

  /** Hủy toàn bộ timer (khi Durable Object bị dọn dẹp) */
  dispose() {
    this.clearTimer();
    this.mining.stop(this.miners);
    for (const p of this.players.values()) if (p.leaveTimer) clearTimeout(p.leaveTimer);
  }

  private reset() {
    this.dispose();
    this.created = false;
    this.hostId = null;
    this.mode = 'coop';
    this.teamwork = false;
    this.toLobby();
  }

  // ───────────────────────── Tin nhắn ─────────────────────────

  handle(id: string, msg: ClientMsg) {
    const p = this.players.get(id);
    if (!p || !msg || typeof msg !== 'object') return;
    if (!this.allowMessage(p)) return;

    switch (msg.t) {
      case 'mode': return this.setMode(id, msg.mode);
      case 'teamwork': return this.setTeamwork(id, msg.on);
      case 'swap': return this.swap(id);
      case 'pick': return this.pick(p, msg.hero, msg.skin);
      case 'start': return this.start(id);
      case 'lobby': return this.backToLobby(id);
      case 'fire': return this.fire(p, msg.at);
      case 'dynamite': return this.useDynamite(p);
      case 'buy': return this.buy(p, msg.key);
      case 'ready': return this.setReady(p);
      case 'react': return this.react(p, msg.emoji);
      default: return;
    }
  }

  /** Chống spam: tối đa MSG_PER_SECOND tin/giây/người */
  private allowMessage(p: Player): boolean {
    const now = this.clock();
    if (now - p.msgWindowStart >= 1000) {
      p.msgWindowStart = now;
      p.msgCount = 0;
    }
    return ++p.msgCount <= MSG_PER_SECOND;
  }

  private setMode(id: string, mode: unknown) {
    if (id !== this.hostId || this.phase !== 'lobby' || !MODES.includes(mode as Mode)) return;
    this.mode = mode as Mode;
    this.broadcastRoom();
  }

  private setTeamwork(id: string, on: unknown) {
    if (id !== this.hostId || (this.phase !== 'lobby' && this.phase !== 'gameOver')) return;
    this.teamwork = !!on;
    this.broadcastRoom();
  }

  /** Chủ phòng đổi nhân vật Bubu ⇄ Dudu */
  private swap(id: string) {
    if (id !== this.hostId || this.phase !== 'lobby') return;
    for (const p of this.players.values()) {
      p.hero = p.hero === 'bubu' ? 'dudu' : 'bubu';
      p.skin = 0;
      p.claw = swingClaw(this.clock(), START_PHASE[p.hero]);
    }
    this.broadcastRoom();
  }

  /** Người chơi tự chọn nhân vật + ảnh. Nhân vật người kia đang giữ thì không chọn được. */
  private pick(p: Player, hero: unknown, skin: unknown) {
    if (this.phase !== 'lobby' || !HEROES.includes(hero as Hero)) return;
    const n = Number(skin);
    if (!Number.isInteger(n) || n < 0 || n > MAX_SKIN) return;
    if (this.miners.some((x) => x.id !== p.id && x.hero === hero)) return;
    p.hero = hero as Hero;
    p.skin = n;
    p.claw = swingClaw(this.clock(), START_PHASE[p.hero]);
    this.broadcastRoom();
  }

  private get readyToPlay() {
    return this.players.size === LIMITS.maxPlayers && this.miners.every((p) => p.connected);
  }

  private start(id: string) {
    const canStart = this.phase === 'lobby' || this.phase === 'gameOver';
    if (id !== this.hostId || !canStart || !this.readyToPlay) return;
    for (const p of this.players.values()) {
      p.money = 0;
      p.dynamite = 0;
      p.nextBuffs = noBuffs();
    }
    this.teamMoney = 0;
    this.startLevel(1);
  }

  private backToLobby(id: string) {
    if (id !== this.hostId || this.phase !== 'gameOver') return;
    this.toLobby();
    this.broadcastRoom();
  }

  private toLobby() {
    this.clearTimer();
    this.mining.stop(this.miners);
    this.mining.items = [];
    this.phase = 'lobby';
    this.level = 0;
    this.shop = null;
    this.passed = null;
    this.endsAt = 0;
    this.special = null;
    this.quest = null;
    this.levelTarget = 0;
  }

  // ───────────────────────── Các màn chơi ─────────────────────────

  private startLevel(level: number) {
    this.level = level;
    this.shop = null;
    this.passed = null;
    for (const p of this.players.values()) {
      p.buffs = p.nextBuffs;
      p.nextBuffs = noBuffs();
      p.levelGain = 0;
      p.ready = false;
      p.lastLatch = null;
    }
    this.special = specialFor(level, this.teamwork);
    const items = generateField(level, this.rng, { special: this.special, mega: this.teamwork && this.mode === 'coop' });
    this.setGoals(level, items);
    this.combo.clear();
    this.mining.reset(items, this.miners, this.special === 'wind');
    this.phase = 'intro';
    this.schedule(GAME.introTime, () => this.beginPlay());
    this.broadcastRoom();
  }

  /** Hợp sức: mục tiêu = tiền hiện có + phần phải đào thêm của màn; kèm 1 nhiệm vụ phụ */
  private setGoals(level: number, items: ItemView[]) {
    if (this.mode !== 'coop') {
      this.levelTarget = 0;
      this.quest = null;
      return;
    }
    const gain = gainFor(level, items);
    this.levelTarget = this.teamMoney + gain;
    this.quest = questFor(items, gain, this.rng);
  }

  private beginPlay() {
    this.mining.reset(this.mining.items, this.miners, this.special === 'wind');
    this.phase = 'play';
    const time = levelTimeFor(this.level, this.special);
    this.schedule(time, () => this.endLevel());
    if (this.special === 'quake') this.quakeTimer = setTimeout(() => this.quake(), time / 2);
    this.broadcastRoom();
  }

  /** Động đất giữa màn: các món chưa bị móc đổi chỗ */
  private quake() {
    this.quakeTimer = null;
    if (this.phase !== 'play') return;
    this.mining.items = relocate(this.mining.items, this.rng);
    this.broadcast({ t: 'fx', fx: { kind: 'quake' } });
    this.broadcast({ t: 'fx', fx: { kind: 'banner', text: '🪨 Động đất! Mọi thứ đổi chỗ!', color: '#8f5a32' } });
    this.broadcastRoom();
  }

  private endLevel() {
    this.mining.stop(this.miners);
    this.settleQuest();
    this.phase = 'levelEnd';
    this.passed = this.mode === 'coop' ? this.teamMoney >= this.target : null;
    this.schedule(GAME.levelEndTime, () => this.afterLevel());
    this.broadcastRoom();
  }

  private get target() {
    return this.mode === 'coop' ? this.levelTarget : 0;
  }

  /** Hết màn: hoàn thành nhiệm vụ phụ thì cộng thưởng vào túi chung */
  private settleQuest() {
    const q = this.quest;
    if (!q || !questDone(q)) return;
    this.teamMoney += q.reward;
    this.broadcast({ t: 'fx', fx: { kind: 'banner', text: `🎯 Hoàn thành nhiệm vụ! +$${q.reward}`, color: '#14a03c' } });
  }

  private afterLevel() {
    const lastVersus = this.mode === 'versus' && this.level >= GAME.versusLevels;
    if (this.passed === false || lastVersus) return this.gameOver();
    this.openShop();
  }

  private gameOver() {
    this.clearTimer();
    this.phase = 'gameOver';
    this.endsAt = 0;
    this.broadcastRoom();
  }

  private openShop() {
    this.shop = shopOffer(this.level + 1, this.rng);
    for (const p of this.players.values()) {
      p.bought = [];
      p.ready = false;
      p.buffs = noBuffs();
    }
    this.phase = 'shop';
    this.schedule(GAME.shopTime, () => this.startLevel(this.level + 1));
    this.broadcastRoom();
  }

  private onMiningChange() {
    if (this.phase === 'play' && this.mining.cleared && this.miners.every((p) => p.claw.state === 'swing')) {
      this.endLevel();
      return;
    }
    this.broadcastRoom();
  }

  // ───────────────────────── Hành động khi chơi ─────────────────────────

  private fire(p: Player, at: unknown) {
    if (this.phase !== 'play') return;
    this.mining.fire(p, Number(at));
  }

  private useDynamite(p: Player) {
    if (this.phase !== 'play') return;
    this.mining.dynamite(p);
  }

  /** Móc vừa trúng món: đá thì hỏng nhiệm vụ "không móc đá"; 2 người móc trúng món giá trị liên tiếp → combo */
  private onLatch(p: Player, item: ItemView) {
    if (this.quest?.kind === 'noRock' && isRock(item.kind)) this.quest.failed = true;
    if (this.mode !== 'coop' || !isValuable(item.kind)) return;
    const now = this.clock();
    const prev = this.miners.find((x) => x.id !== p.id)?.lastLatch;
    p.lastLatch = { at: now, id: item.id };
    if (!prev || now - prev.at > GAME.comboWindow) return;
    this.combo.add(prev.id);
    this.combo.add(item.id);
    this.broadcast({ t: 'fx', fx: { kind: 'banner', text: `🔥 COMBO ×${GAME.comboMult}!`, color: '#ff4d00' } });
  }

  /** Kéo món lên tới nơi: chia đều cho người cùng kéo, combo ×1.5, túi tham lam ×2 */
  private award(crew: Player[], item: ItemView) {
    const prize = prizeFor(item.kind, crew[0].buffs, this.rng);
    const mult = this.combo.has(item.id) ? GAME.comboMult : 1;
    const share = Math.round((prize.money * mult) / crew.length);
    for (const p of crew) this.pay(p, share, prize, item.kind);
    this.questProgress(item.kind);
  }

  private pay(p: Player, share: number, prize: Prize, kind: ItemKind) {
    const money = p.buffs.curse ? share * CURSE.money : share;
    p.money += money;
    p.levelGain += money;
    if (this.mode === 'coop') this.teamMoney += money;
    p.dynamite += prize.dynamite;
    if (prize.strength) p.buffs.strength = true;
    this.broadcast({ t: 'fx', fx: { kind: 'cash', by: p.id, amount: money, item: kind, note: prize.note } });
  }

  private questProgress(kind: ItemKind) {
    const q = this.quest;
    if (!q || q.kind === 'noRock' || !QUEST_KINDS[q.kind].includes(kind)) return;
    q.progress++;
    if (q.progress === q.goal) {
      this.broadcast({ t: 'fx', fx: { kind: 'banner', text: '🎯 Xong nhiệm vụ! Thưởng khi hết màn', color: '#14a03c' } });
    }
  }

  // ───────────────────────── Cửa hàng ─────────────────────────

  private wallet(p: Player): number {
    return this.mode === 'coop' ? this.teamMoney : p.money;
  }

  private buy(p: Player, key: unknown) {
    const offer = this.shop?.find((o) => o.key === key);
    if (this.phase !== 'shop' || !offer || p.bought.includes(offer.key)) return;
    if (this.wallet(p) < offer.price) return;
    if (this.mode === 'coop') this.teamMoney -= offer.price;
    else p.money -= offer.price;
    p.bought.push(offer.key);
    if (offer.key === 'dynamite') p.dynamite++;
    else p.nextBuffs[offer.key] = true;
    this.notifyOthers(p.id, `${p.name} đã mua ${SHOP[offer.key].emoji} ${SHOP[offer.key].name}`);
    this.broadcastRoom();
  }

  private setReady(p: Player) {
    if (this.phase !== 'shop') return;
    p.ready = !p.ready;
    const all = this.miners.every((x) => x.ready || !x.connected);
    if (all) this.startLevel(this.level + 1);
    else this.broadcastRoom();
  }

  private react(p: Player, emoji: unknown) {
    const now = this.clock();
    if (!REACTIONS.includes(emoji as (typeof REACTIONS)[number])) return;
    if (now - p.lastReact < LIMITS.reactCooldown) return;
    p.lastReact = now;
    this.broadcast({ t: 'react', from: p.id, emoji: emoji as string });
  }

  // ───────────────────────── Gửi trạng thái ─────────────────────────

  private schedule(ms: number, fn: () => void) {
    this.clearTimer();
    this.endsAt = this.clock() + ms;
    this.timer = setTimeout(fn, ms);
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    if (this.quakeTimer) clearTimeout(this.quakeTimer);
    this.timer = null;
    this.quakeTimer = null;
  }

  private playerView(p: Player): PlayerView {
    return {
      id: p.id, name: p.name, hero: p.hero, skin: p.skin, connected: p.connected, money: p.money, levelGain: p.levelGain,
      dynamite: p.dynamite, buffs: this.phase === 'shop' ? p.nextBuffs : p.buffs, bought: p.bought,
      ready: p.ready, claw: p.claw,
    };
  }

  view(): RoomView {
    return {
      code: this.code,
      hostId: this.hostId,
      mode: this.mode,
      phase: this.phase,
      level: this.level,
      levels: this.mode === 'versus' ? GAME.versusLevels : 0,
      target: this.target,
      teamMoney: this.teamMoney,
      teamwork: this.teamwork,
      special: this.special,
      quest: this.quest ? { ...this.quest } : null,
      players: this.miners.map((p) => this.playerView(p)),
      items: this.mining.items,
      shop: this.shop,
      result: this.phase === 'levelEnd' || this.phase === 'gameOver' ? { passed: this.passed } : null,
      endsAt: this.endsAt,
      now: this.clock(),
    };
  }

  private broadcastRoom() {
    this.broadcast({ t: 'room', room: this.view() });
  }

  private broadcast(msg: ServerMsg) {
    for (const id of this.players.keys()) this.transport.send(id, msg);
  }

  private notifyOthers(id: string, text: string) {
    for (const other of this.players.keys()) {
      if (other !== id) this.transport.send(other, { t: 'notice', text });
    }
  }
}
