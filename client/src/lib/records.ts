// Kỷ lục lưu trên máy, theo từng người chơi cùng (tên bạn chơi cùng)
import type { RoomView } from '../../../shared/protocol';

const KEY = 'dao-vang:records';

export interface Best {
  /** Hợp sức: số màn đã qua nhiều nhất */
  coopLevel: number;
  /** Hợp sức: tổng tiền đào được nhiều nhất trong 1 ván */
  coopMoney: number;
  /** Đối đầu: tiền của mình nhiều nhất trong 1 ván */
  versusMoney: number;
}

const empty = (): Best => ({ coopLevel: 0, coopMoney: 0, versusMoney: 0 });

function loadAll(): { [partner: string]: Best } {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

function saveAll(all: { [partner: string]: Best }) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* bị chặn */
  }
}

const partnerKey = (name: string) => name.trim().toLowerCase();

export function partnerOf(room: RoomView, you: string | null): string | null {
  return room.players.find((p) => p.id !== you)?.name ?? null;
}

export function recordWith(partner: string): Best | null {
  return loadAll()[partnerKey(partner)] ?? null;
}

/** Kết quả ván vừa xong (theo chế độ) */
function resultOf(room: RoomView, you: string | null): Partial<Best> {
  if (room.mode === 'coop') {
    return { coopLevel: room.level - 1, coopMoney: room.players.reduce((s, p) => s + p.money, 0) };
  }
  return { versusMoney: room.players.find((p) => p.id === you)?.money ?? 0 };
}

/** Ván đã ghi gần nhất: gọi lại cho cùng 1 ván (React vẽ lại) thì trả kết quả cũ, không ghi 2 lần */
let lastSaved: { sig: string; broken: (keyof Best)[] } | null = null;

/** Ghi kỷ lục khi hết ván. Trả về các mục vừa phá kỷ lục. */
export function saveResult(room: RoomView, you: string | null): (keyof Best)[] {
  const partner = partnerOf(room, you);
  if (!partner) return [];
  const sig = `${room.code}:${room.mode}:${room.level}:${room.players.map((p) => p.money).join(',')}`;
  if (lastSaved?.sig === sig) return lastSaved.broken;
  const broken = writeBest(partner, resultOf(room, you));
  lastSaved = { sig, broken };
  return broken;
}

function writeBest(partner: string, result: Partial<Best>): (keyof Best)[] {
  const all = loadAll();
  const key = partnerKey(partner);
  const old = { ...empty(), ...all[key] };
  const next = { ...old };
  const broken: (keyof Best)[] = [];
  for (const [k, v] of Object.entries(result) as [keyof Best, number][]) {
    if (v > old[k]) {
      next[k] = v;
      broken.push(k);
    }
  }
  all[key] = next;
  saveAll(all);
  return broken;
}
