import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ITEMS } from '../shared/items';
import { CLAW, PIVOTS, WORLD, dirOf, firstHit, rayHit, rayToWall } from '../shared/physics';
import { GAME, type ItemKind, type ItemView, type RoomView, type ServerMsg } from '../shared/protocol';
import { gainFor, generateField, levelTimeFor, minFieldValue, seeded, specialFor } from '../server/src/field';
import { Game } from '../server/src/game';
import { holdPrediction, predictFire } from '../client/src/lib/predict';

describe('hình học móc câu', () => {
  it('thả thẳng xuống trúng món nằm ngay bên dưới', () => {
    const p = PIVOTS.bubu;
    const item = { x: p.x, y: 400, r: 20 };
    const dist = rayHit(p, dirOf(0), item);
    expect(dist).toBeCloseTo(400 - p.y - 20 - CLAW.radius, 5);
  });

  it('trượt món nằm lệch sang bên', () => {
    expect(rayHit(PIVOTS.bubu, dirOf(0), { x: PIVOTS.dudu.x + 100, y: 400, r: 20 })).toBeNull();
  });

  it('chọn món gần nhất trên đường đi', () => {
    const p = PIVOTS.dudu;
    const items = [{ x: p.x, y: 500, r: 20 }, { x: p.x, y: 300, r: 20 }];
    expect(firstHit(p, dirOf(0), items, 1000)?.item.y).toBe(300);
  });

  it('thả xiên thì chạm mép bên', () => {
    const d = dirOf(CLAW.swingAmp);
    const dist = rayToWall(PIVOTS.dudu, d);
    expect(PIVOTS.dudu.x + d.x * dist).toBeCloseTo(WORLD.w - CLAW.radius, 3);
  });
});

describe('bãi đào', () => {
  it('các món không chồng lên nhau và đủ giá trị', () => {
    for (let level = 1; level <= 8; level++) {
      const items = generateField(level, seeded(level * 7));
      const value = items.reduce((s, it) => s + ITEMS[it.kind].value, 0);
      expect(value).toBeGreaterThanOrEqual(minFieldValue(level));
      for (const a of items) {
        for (const b of items) {
          if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r);
        }
      }
    }
  });

  it('càng về sau càng khó: phải đào phần lớn bãi hơn, ít giờ hơn', () => {
    const share = (l: number) => {
      const items = generateField(l, seeded(l));
      const value = items.reduce((s, it) => s + (it.kind === 'bag' ? 0 : ITEMS[it.kind].value), 0);
      return gainFor(l, items) / value;
    };
    expect(share(1)).toBeGreaterThan(0.35);
    expect(share(1)).toBeLessThan(0.5);
    expect(share(20)).toBeGreaterThan(0.7);
    expect(levelTimeFor(1, null)).toBe(GAME.levelTime);
    expect(levelTimeFor(10, null)).toBeLessThan(levelTimeFor(1, null));
    expect(levelTimeFor(40, null)).toBe(GAME.minLevelTime);
    expect(levelTimeFor(5, 'treasure')).toBe(GAME.treasureTime);
  });

  it('mỗi 5 màn có màn đặc biệt; màn đêm tối chỉ có khi bật chế độ nói chuyện', () => {
    expect(specialFor(4, false)).toBeNull();
    const off = [5, 10, 15, 20, 25, 30].map((l) => specialFor(l, false));
    const on = [5, 10, 15, 20, 25, 30].map((l) => specialFor(l, true));
    expect(off).not.toContain('night');
    expect(off).not.toContain(null);
    expect(on).toContain('night');
  });

  it('vàng siêu to chỉ có khi bật chế độ nói chuyện; màn kho báu toàn kim cương', () => {
    const kinds = (mega: boolean, special: 'treasure' | null = null) =>
      generateField(6, seeded(3), { special, mega }).map((it) => it.kind);
    expect(kinds(false)).not.toContain('goldMega');
    expect(kinds(true)).toContain('goldMega');
    const treasure = kinds(true, 'treasure');
    expect(treasure).not.toContain('goldMega');
    expect(treasure.filter((k) => k === 'diamond').length).toBeGreaterThanOrEqual(7);
  });

  it('chuột chũi luôn chạy qua lại', () => {
    const moles = generateField(8, seeded(5)).filter((it) => it.kind === 'mole' || it.kind === 'moleGem');
    expect(moles.length).toBeGreaterThan(0);
    for (const m of moles) expect(m.move).not.toBeNull();
  });
});

// ───────────────────────── Luồng chơi ─────────────────────────

function setup(mode: 'coop' | 'versus' = 'coop') {
  const inbox = new Map<string, ServerMsg[]>();
  const game = new Game('ROOM1', {
    send: (id, msg) => {
      if (!inbox.has(id)) inbox.set(id, []);
      inbox.get(id)!.push(msg);
    },
  }, seeded(1));
  game.join('a', 'An', true);
  game.join('b', 'Bình', false);
  game.handle('a', { t: 'mode', mode });
  game.handle('a', { t: 'start' });
  vi.advanceTimersByTime(GAME.introTime);
  return { game, inbox };
}

const view = (game: Game): RoomView => game.view();

/** Thay bãi đào bằng danh sách món tự chọn */
function setItems(game: Game, items: Array<[ItemKind, number, number]>) {
  const list: ItemView[] = items.map(([kind, x, y], i) => ({ id: 100 + i, kind, x, y, r: ITEMS[kind].r, claimedBy: null, move: null }));
  (game as unknown as { mining: { items: ItemView[] } }).mining.items = list;
}

describe('ván chơi', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });
  afterEach(() => vi.useRealTimers());

  it('chủ phòng là Dudu, người vào sau là Bubu', () => {
    const { game } = setup();
    const heroes = Object.fromEntries(view(game).players.map((p) => [p.id, p.hero]));
    expect(heroes).toEqual({ a: 'dudu', b: 'bubu' });
    expect(view(game).phase).toBe('play');
  });

  it('chọn ảnh: không chọn được nhân vật người kia đang giữ, đổi ⇄ thì về ảnh đầu', () => {
    const game = new Game('ROOM2', { send: () => undefined }, seeded(2));
    game.join('a', 'An', true);
    game.join('b', 'Bình', false);
    const me = (id: string) => view(game).players.find((p) => p.id === id)!;
    game.handle('a', { t: 'pick', hero: 'dudu', skin: 2 });
    expect(me('a')).toMatchObject({ hero: 'dudu', skin: 2 });
    game.handle('b', { t: 'pick', hero: 'dudu', skin: 1 }); // Dudu đã có chủ
    expect(me('b')).toMatchObject({ hero: 'bubu', skin: 0 });
    game.handle('b', { t: 'pick', hero: 'bubu', skin: 3 });
    expect(me('b')).toMatchObject({ hero: 'bubu', skin: 3 });
    game.handle('b', { t: 'pick', hero: 'bubu', skin: -1 }); // ảnh không hợp lệ
    expect(me('b').skin).toBe(3);
    game.handle('a', { t: 'swap' });
    expect(me('a')).toMatchObject({ hero: 'bubu', skin: 0 });
    expect(me('b')).toMatchObject({ hero: 'dudu', skin: 0 });
  });

  it('móc trúng vàng, kéo lên và được cộng tiền', () => {
    const { game } = setup();
    setItems(game, [['goldM', PIVOTS.dudu.x, 400], ['goldS', 900, 600]]);
    game.handle('a', { t: 'fire', at: Date.now() }); // pha 0 → thả thẳng xuống
    expect(view(game).players.find((p) => p.id === 'a')!.claw.state).toBe('extend');
    vi.advanceTimersByTime(10_000);
    const room = view(game);
    expect(room.teamMoney).toBe(ITEMS.goldM.value);
    expect(room.players.find((p) => p.id === 'a')!.money).toBe(ITEMS.goldM.value);
    expect(room.items.map((it) => it.kind)).toEqual(['goldS']);
  });

  it('mạng điện thoại trễ 1 giây: móc vẫn thả đúng góc lúc người chơi bấm', () => {
    const { game } = setup();
    setItems(game, [['goldS', 900, 640]]);
    vi.advanceTimersByTime(700); // móc đang đung đưa lệch sang một bên
    const pressedAt = Date.now();
    const seen = predictFire(view(game), view(game).players.find((p) => p.id === 'a')!, pressedAt);
    vi.advanceTimersByTime(1000); // lệnh tới server trễ 1 giây
    game.handle('a', { t: 'fire', at: pressedAt });
    const claw = view(game).players.find((p) => p.id === 'a')!.claw;
    expect(claw.state).toBe('extend');
    expect(claw.angle).toBeCloseTo(seen.players.find((p) => p.id === 'a')!.claw.angle, 6);
  });

  it('tin phòng cũ tới trước lệnh thả móc → dây vẫn thả, không biến mất', () => {
    const { game } = setup();
    vi.advanceTimersByTime(500);
    const pressedAt = Date.now();
    const stale = { ...view(game), now: pressedAt + 100 }; // server chưa nhận lệnh, móc mình vẫn đung đưa
    const held = holdPrediction(stale, 'a', pressedAt);
    expect(held?.players.find((p) => p.id === 'a')!.claw.state).toBe('extend');
    expect(held?.players.find((p) => p.id === 'b')!.claw.state).toBe('swing');
    game.handle('a', { t: 'fire', at: pressedAt });
    expect(holdPrediction(view(game), 'a', pressedAt)).toBeNull(); // server đã xử lý → dùng kết quả server
    expect(holdPrediction({ ...stale, now: pressedAt + 5000 }, 'a', pressedAt)).toBeNull(); // chờ quá lâu → bỏ
  });

  it('không thả móc lại khi móc đang chạy', () => {
    const { game } = setup();
    setItems(game, [['rockL', PIVOTS.dudu.x, 500], ['goldS', 900, 600]]);
    game.handle('a', { t: 'fire', at: Date.now() });
    const before = view(game).players.find((p) => p.id === 'a')!.claw;
    vi.advanceTimersByTime(100);
    game.handle('a', { t: 'fire', at: Date.now() });
    expect(view(game).players.find((p) => p.id === 'a')!.claw.at).toBe(before.at);
  });

  it('thùng TNT nổ phá các món xung quanh', () => {
    const { game } = setup();
    const x = PIVOTS.dudu.x;
    setItems(game, [['tnt', x, 300], ['goldL', x + 90, 330], ['goldS', 900, 640]]);
    game.handle('a', { t: 'fire', at: Date.now() });
    vi.advanceTimersByTime(5_000);
    const room = view(game);
    expect(room.items.map((it) => it.kind)).toEqual(['goldS']);
    expect(room.teamMoney).toBe(0);
  });

  it('thuốc nổ phá món đang kéo', () => {
    const { game } = setup();
    setItems(game, [['goldXL', PIVOTS.dudu.x, 450], ['goldS', 900, 640]]);
    (game as unknown as { players: Map<string, { dynamite: number }> }).players.get('a')!.dynamite = 1;
    game.handle('a', { t: 'fire', at: Date.now() });
    vi.advanceTimersByTime(1_000); // đã chạm, đang kéo rất chậm
    expect(view(game).players.find((p) => p.id === 'a')!.claw.itemId).not.toBeNull();
    game.handle('a', { t: 'dynamite' });
    vi.advanceTimersByTime(2_000);
    const me = view(game).players.find((p) => p.id === 'a')!;
    expect(me.claw.state).toBe('swing');
    expect(me.dynamite).toBe(0);
    expect(view(game).teamMoney).toBe(0);
  });

  it('Hợp sức: không đạt mục tiêu thì thua', () => {
    const { game } = setup('coop');
    vi.advanceTimersByTime(GAME.levelTime);
    expect(view(game).phase).toBe('levelEnd');
    expect(view(game).result?.passed).toBe(false);
    vi.advanceTimersByTime(GAME.levelEndTime);
    expect(view(game).phase).toBe('gameOver');
  });

  it('Đối đầu: hết màn thì vào cửa hàng, mua đồ trừ tiền của mình', () => {
    const { game } = setup('versus');
    setItems(game, [['goldL', PIVOTS.dudu.x, 400], ['goldS', 900, 600]]);
    game.handle('a', { t: 'fire', at: Date.now() });
    vi.advanceTimersByTime(GAME.levelTime + GAME.levelEndTime);
    const room = view(game);
    expect(room.phase).toBe('shop');
    const offer = room.shop![0];
    const before = room.players.find((p) => p.id === 'a')!.money;
    game.handle('a', { t: 'buy', key: offer.key });
    const after = view(game).players.find((p) => p.id === 'a')!;
    if (before >= offer.price) expect(after.money).toBe(before - offer.price);
    else expect(after.money).toBe(before);
    game.handle('a', { t: 'ready' });
    game.handle('b', { t: 'ready' });
    expect(view(game).phase).toBe('intro');
    expect(view(game).level).toBe(2);
  });

  it('dọn sạch bãi thì kết thúc màn sớm', () => {
    const { game } = setup();
    setItems(game, [['goldS', PIVOTS.dudu.x, 300]]);
    game.handle('a', { t: 'fire', at: Date.now() });
    vi.advanceTimersByTime(3_000);
    expect(view(game).phase).toBe('levelEnd');
  });
});
