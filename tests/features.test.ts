// Các tính năng thêm cho vui: vàng siêu to cần 2 móc, chuột chũi chạy, combo, nhiệm vụ phụ, túi tham lam, động đất, gió
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ITEMS } from '../shared/items';
import { CLAW, PIVOTS, dirOf, firstHit, swingAngle } from '../shared/physics';
import { GAME, type ItemKind, type ItemMove, type ItemView, type QuestView, type RoomView } from '../shared/protocol';
import { seeded } from '../server/src/field';
import { Game } from '../server/src/game';

interface Internals {
  mining: { items: ItemView[] };
  quest: QuestView | null;
  players: Map<string, { buffs: { curse: boolean } }>;
  quake(): void;
}

const inside = (game: Game) => game as unknown as Internals;

function setup(teamwork = false) {
  const game = new Game('ROOM', { send: () => undefined }, seeded(1));
  game.join('a', 'An', true); // Dudu (bên phải)
  game.join('b', 'Bình', false); // Bubu (bên trái)
  game.handle('a', { t: 'teamwork', on: teamwork });
  game.handle('a', { t: 'start' });
  vi.advanceTimersByTime(GAME.introTime);
  return game;
}

const view = (game: Game): RoomView => game.view();
const claw = (game: Game, id: string) => view(game).players.find((p) => p.id === id)!.claw;
const money = (game: Game, id: string) => view(game).players.find((p) => p.id === id)!.money;

function item(id: number, kind: ItemKind, x: number, y: number, move: ItemMove | null = null): ItemView {
  return { id, kind, x, y, r: ITEMS[kind].r, claimedBy: null, move };
}

function setItems(game: Game, items: ItemView[]) {
  inside(game).mining.items = items;
}

/** Thêm 1 món ở góc xa để bãi không bị "dọn sạch" làm hết màn sớm */
const spare = () => item(99, 'goldS', 960, 650);

/** Bubu (pha 0) và Dudu (pha π) cùng chếch vào giữa sau bấy nhiêu ms — để cả 2 móc trúng vàng siêu to ở giữa */
const AIM_CENTER_MS = 94;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
});
afterEach(() => vi.useRealTimers());

describe('vàng siêu to (chế độ nói chuyện)', () => {
  it('1 móc: giữ chờ bạn, không ai tới thì tuột, vàng vẫn nằm đó', () => {
    const game = setup(true);
    setItems(game, [item(1, 'goldMega', 500, 500), spare()]);
    vi.advanceTimersByTime(AIM_CENTER_MS);
    game.handle('b', { t: 'fire', at: Date.now() });
    vi.advanceTimersByTime(900);
    expect(claw(game, 'b').state).toBe('hold');
    vi.advanceTimersByTime(GAME.megaWait + 2000);
    expect(claw(game, 'b').state).toBe('swing');
    expect(view(game).items.find((it) => it.id === 1)?.claimedBy).toBeNull();
    expect(view(game).teamMoney).toBe(0);
  });

  it('2 móc cùng trúng → kéo lên được, chia đôi tiền', () => {
    const game = setup(true);
    setItems(game, [item(1, 'goldMega', 500, 500), spare()]);
    vi.advanceTimersByTime(AIM_CENTER_MS);
    game.handle('a', { t: 'fire', at: Date.now() });
    game.handle('b', { t: 'fire', at: Date.now() });
    vi.advanceTimersByTime(900);
    expect(claw(game, 'a').state).toBe('retract');
    expect(claw(game, 'b').state).toBe('retract');
    expect(claw(game, 'a').endsAt).toBe(claw(game, 'b').endsAt);
    vi.advanceTimersByTime(15_000);
    expect(view(game).teamMoney).toBe(ITEMS.goldMega.value);
    expect(money(game, 'a')).toBe(ITEMS.goldMega.value / 2);
    expect(money(game, 'b')).toBe(ITEMS.goldMega.value / 2);
  });
});

describe('chuột chũi', () => {
  it('móc trúng chuột đang chạy (chỗ nó chạy tới chứ không phải chỗ cũ)', () => {
    const game = setup();
    const x = PIVOTS.dudu.x;
    const mole = item(1, 'moleGem', x - 60, 400, { from: x - 60, to: x + 200, speed: 150, at: Date.now() });
    expect(firstHit(PIVOTS.dudu, dirOf(0), [mole], 1000)).toBeNull(); // đứng yên ở chỗ cũ thì trượt
    setItems(game, [mole, spare()]);
    game.handle('a', { t: 'fire', at: Date.now() }); // thả thẳng xuống
    vi.advanceTimersByTime(800);
    const caught = view(game).items.find((it) => it.id === 1)!;
    expect(caught.move).toBeNull();
    expect(Math.abs(caught.x - x)).toBeLessThan(ITEMS.moleGem.r + CLAW.radius);
    vi.advanceTimersByTime(5_000);
    expect(view(game).teamMoney).toBe(ITEMS.moleGem.value);
  });
});

describe('combo, nhiệm vụ phụ, túi tham lam', () => {
  it('2 người móc trúng vàng gần như cùng lúc → combo ×1.5', () => {
    const game = setup();
    setItems(game, [item(1, 'goldM', PIVOTS.dudu.x, 300), item(2, 'goldM', PIVOTS.bubu.x, 300), spare()]);
    game.handle('a', { t: 'fire', at: Date.now() });
    game.handle('b', { t: 'fire', at: Date.now() });
    vi.advanceTimersByTime(5_000);
    expect(view(game).teamMoney).toBe(2 * ITEMS.goldM.value * GAME.comboMult);
  });

  it('nhiệm vụ "không móc đá": móc trúng đá là hỏng', () => {
    const game = setup();
    inside(game).quest = { kind: 'noRock', goal: 0, progress: 0, failed: false, reward: 200 };
    setItems(game, [item(1, 'rockS', PIVOTS.dudu.x, 300), spare()]);
    game.handle('a', { t: 'fire', at: Date.now() });
    vi.advanceTimersByTime(1_000);
    expect(view(game).quest?.failed).toBe(true);
  });

  it('nhiệm vụ "lấy kim cương": xong thì cộng thưởng lúc hết màn', () => {
    const game = setup();
    inside(game).quest = { kind: 'diamonds', goal: 1, progress: 0, failed: false, reward: 200 };
    setItems(game, [item(1, 'diamond', PIVOTS.dudu.x, 300)]);
    game.handle('a', { t: 'fire', at: Date.now() });
    vi.advanceTimersByTime(3_000); // dọn sạch bãi → hết màn
    expect(view(game).phase).toBe('levelEnd');
    expect(view(game).quest?.progress).toBe(1);
    expect(view(game).teamMoney).toBe(ITEMS.diamond.value + 200);
  });

  it('túi tham lam: tiền ×2 nhưng kéo chậm hơn', () => {
    const plain = setup();
    setItems(plain, [item(1, 'goldM', PIVOTS.dudu.x, 300), spare()]);
    plain.handle('a', { t: 'fire', at: Date.now() });
    vi.advanceTimersByTime(600);
    const normal = claw(plain, 'a');

    const greedy = setup();
    inside(greedy).players.get('a')!.buffs.curse = true;
    setItems(greedy, [item(1, 'goldM', PIVOTS.dudu.x, 300), spare()]);
    greedy.handle('a', { t: 'fire', at: Date.now() });
    vi.advanceTimersByTime(600);
    const slow = claw(greedy, 'a');
    expect(slow.endsAt - slow.at).toBeGreaterThan(normal.endsAt - normal.at);
    vi.advanceTimersByTime(5_000);
    expect(money(greedy, 'a')).toBe(ITEMS.goldM.value * 2);
  });
});

describe('chế độ nói chuyện, động đất, gió', () => {
  it('chỉ chủ phòng bật / tắt được, và chỉ ở phòng chờ', () => {
    const game = new Game('ROOM', { send: () => undefined }, seeded(1));
    game.join('a', 'An', true);
    game.join('b', 'Bình', false);
    game.handle('b', { t: 'teamwork', on: true });
    expect(view(game).teamwork).toBe(false);
    game.handle('a', { t: 'teamwork', on: true });
    expect(view(game).teamwork).toBe(true);
    game.handle('a', { t: 'start' });
    game.handle('a', { t: 'teamwork', on: false });
    expect(view(game).teamwork).toBe(true);
  });

  it('động đất: món nằm yên đổi chỗ, món đang bị móc giữ thì không', () => {
    const game = setup();
    const items = [item(1, 'goldM', PIVOTS.dudu.x, 300), item(2, 'goldL', 150, 500), item(3, 'rockL', 850, 600)];
    setItems(game, items);
    game.handle('a', { t: 'fire', at: Date.now() }); // móc nhắm vào món 1
    inside(game).quake();
    const after = view(game).items;
    expect(after.find((it) => it.id === 1)).toMatchObject({ x: PIVOTS.dudu.x, y: 300 });
    const moved = [2, 3].filter((id) => {
      const before = items.find((it) => it.id === id)!;
      const now = after.find((it) => it.id === id)!;
      return now.x !== before.x || now.y !== before.y;
    });
    expect(moved.length).toBeGreaterThan(0);
  });

  it('gió: móc đưa không đều nhưng không vượt biên độ', () => {
    let differs = false;
    for (let p = 0; p < 20; p += 0.05) {
      expect(Math.abs(swingAngle(p, true))).toBeLessThanOrEqual(CLAW.swingAmp + 1e-9);
      if (Math.abs(swingAngle(p, true) - swingAngle(p, false)) > 0.2) differs = true;
    }
    expect(differs).toBe(true);
  });
});
