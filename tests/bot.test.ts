// Chơi thử tự động: 2 "bot" canh góc móc như người thật, chạy nhiều màn liền trên logic server thật,
// sau mỗi bước kiểm tra không có trạng thái nào bị kẹt hay sai.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isValuable } from '../shared/items';
import { PIVOTS, clawAngle, dirOf, firstHit, rayToWall, sweepHit } from '../shared/physics';
import { GAME, type Mode, type PlayerView, type RoomView, type ServerMsg } from '../shared/protocol';
import { seeded } from '../server/src/field';
import { Game } from '../server/src/game';

const STEP = 50;

interface BotRun {
  game: Game;
  inbox: ServerMsg[];
  rng: () => number;
  /** Lần cuối móc của mỗi người đung đưa (phát hiện móc kẹt) */
  lastSwing: Map<string, number>;
  maxLevel: number;
  specials: Set<string>;
  errors: string[];
}

function newRun(mode: Mode, teamwork: boolean, seed: number): BotRun {
  const inbox: ServerMsg[] = [];
  const game = new Game('BOT', { send: (_id, msg) => inbox.push(msg) }, seeded(seed));
  game.join('a', 'An', true);
  game.join('b', 'Bình', false);
  game.handle('a', { t: 'mode', mode });
  game.handle('a', { t: 'teamwork', on: teamwork });
  game.handle('a', { t: 'start' });
  return { game, inbox, rng: seeded(seed + 1), lastSwing: new Map(), maxLevel: 0, specials: new Set(), errors: [] };
}

/** Bot thả móc khi đang chĩa vào món đáng giá (hoặc thỉnh thoảng thả bừa) */
function wantsFire(room: RoomView, p: PlayerView, rng: () => number): boolean {
  if (p.claw.state !== 'swing') return false;
  const t = Date.now();
  const pivot = PIVOTS[p.hero];
  const dir = dirOf(clawAngle(p.claw, t));
  const free = room.items.filter((it) => !it.claimedBy || it.kind === 'goldMega');
  const wall = rayToWall(pivot, dir);
  const still = firstHit(pivot, dir, free.filter((it) => !it.move), wall);
  const hit = sweepHit(pivot, dir, free.filter((it) => it.move), t, still ? still.dist : wall) ?? still;
  if (hit && isValuable(hit.item.kind)) return rng() < 0.5;
  return rng() < 0.004;
}

function playStep(run: BotRun, room: RoomView) {
  for (const p of room.players) {
    if (wantsFire(room, p, run.rng)) run.game.handle(p.id, { t: 'fire', at: Date.now() - Math.floor(run.rng() * 300) });
    const heavy = p.claw.state === 'retract' && p.claw.itemId !== null && p.claw.speed > -120;
    if (heavy && p.dynamite > 0 && run.rng() < 0.05) run.game.handle(p.id, { t: 'dynamite' });
  }
}

function shopStep(run: BotRun, room: RoomView) {
  for (const p of room.players) {
    const offer = room.shop?.[Math.floor(run.rng() * room.shop.length)];
    if (offer && run.rng() < 0.3) run.game.handle(p.id, { t: 'buy', key: offer.key });
    if (!p.ready && run.rng() < 0.2) run.game.handle(p.id, { t: 'ready' });
  }
}

/** Các điều kiện luôn phải đúng */
function check(run: BotRun, room: RoomView) {
  const err = (m: string) => run.errors.length < 20 && run.errors.push(`màn ${room.level} ${room.phase}: ${m}`);
  if (room.teamMoney < 0) err(`túi chung âm ${room.teamMoney}`);
  const ids = new Set(room.items.map((it) => it.id));
  if (ids.size !== room.items.length) err('trùng id món');
  for (const it of room.items) {
    const owner = it.claimedBy;
    if (owner && owner !== 'boom' && !room.players.some((p) => p.id === owner)) err(`món ${it.id} bị giữ bởi người lạ`);
    if (it.y < 118 || it.y > 680 || it.x < 0 || it.x > 1000) err(`món ${it.id} ra ngoài bãi (${it.x},${it.y})`);
  }
  for (const p of room.players) checkClaw(run, room, p, err);
  if (room.phase === 'play' && room.endsAt < Date.now() - 1000) err('hết giờ mà chưa kết thúc màn');
}

function checkClaw(run: BotRun, room: RoomView, p: PlayerView, err: (m: string) => void) {
  const now = Date.now();
  if (p.claw.state === 'swing' || room.phase !== 'play') run.lastSwing.set(p.id, now);
  const stuck = now - (run.lastSwing.get(p.id) ?? now);
  if (stuck > 25_000) err(`móc ${p.hero} kẹt ${stuck}ms ở trạng thái ${p.claw.state}`);
  if (p.claw.state === 'hold' && room.phase !== 'play') err('móc còn giữ vàng siêu to sau khi hết màn');
  if (p.claw.state !== 'swing' && p.claw.endsAt < now - 500) err(`móc ${p.hero} quá giờ endsAt ở ${p.claw.state}`);
}

/** Chạy tới khi hết ván (hoặc hết giới hạn). god: luôn đủ tiền qua màn để đi được thật xa. */
function play(run: BotRun, maxMs: number, god = false) {
  for (let t = 0; t < maxMs; t += STEP) {
    vi.advanceTimersByTime(STEP);
    const room = run.game.view();
    JSON.stringify(room);
    check(run, room);
    run.maxLevel = Math.max(run.maxLevel, room.level);
    if (room.special) run.specials.add(room.special);
    if (room.phase === 'gameOver') return room;
    if (god && room.phase === 'play' && room.teamMoney < room.target) {
      (run.game as unknown as { teamMoney: number }).teamMoney = room.target;
    }
    if (room.phase === 'play') playStep(run, room);
    if (room.phase === 'shop') shopStep(run, room);
  }
  return run.game.view();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
});
afterEach(() => vi.useRealTimers());

describe('chơi thử tự động', () => {
  it('Hợp sức + nói chuyện: chơi 30 màn liền không có gì kẹt, gặp đủ 4 màn đặc biệt', () => {
    const run = newRun('coop', true, 7);
    play(run, 30 * 80_000, true);
    expect(run.errors).toEqual([]);
    expect(run.maxLevel).toBeGreaterThanOrEqual(30);
    expect([...run.specials].sort()).toEqual(['night', 'quake', 'treasure', 'wind']);
  });

  it('Hợp sức thật (không gian lận): tới lúc nào đó phải thua, không kẹt', () => {
    for (const seed of [1, 2, 3]) {
      const run = newRun('coop', false, seed);
      const end = play(run, 60 * 80_000);
      expect(run.errors).toEqual([]);
      expect(end.phase).toBe('gameOver');
      console.info(`bot (seed ${seed}) thua ở màn ${end.level}`);
    }
  });

  it('Đối đầu 5 màn rồi hết ván; hết ván không còn timer chạy ngầm', () => {
    const run = newRun('versus', true, 4);
    const end = play(run, 6 * 80_000);
    expect(run.errors).toEqual([]);
    expect(end.phase).toBe('gameOver');
    expect(end.level).toBe(GAME.versusLevels);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('một người rớt mạng giữa chừng rồi vào lại: móc không kẹt', () => {
    const run = newRun('coop', true, 5);
    play(run, 10_000);
    run.game.disconnect('b');
    play(run, 3_000);
    run.game.join('b', 'Bình', false);
    play(run, 40_000);
    expect(run.errors).toEqual([]);
  });
});
