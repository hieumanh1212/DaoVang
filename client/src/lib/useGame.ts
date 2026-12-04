import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ClientMsg, Fx, Hero, Mode, PlayerView, RoomView, ServerMsg, ShopKey } from '../../../shared/protocol';
import { wsUrl } from './config';
import { Connection, type Status } from './connection';
import { cashAnchor, type Effects } from './draw';
import { getPlayerId } from './identity';
import { holdPrediction, predictFire } from './predict';
import { buzz } from './perf';
import { sfx } from './sfx';

export interface Notice {
  id: number;
  text: string;
}

export interface GameState {
  status: Status;
  you: string | null;
  room: RoomView | null;
  error: string | null;
  notice: Notice | null;
  /** chênh lệch đồng hồ: giờ server - giờ máy */
  offset: number;
}

const initial: GameState = { status: 'connecting', you: null, room: null, error: null, notice: null, offset: 0 };

let seq = 0;

const newEffects = (): Effects => ({ floats: [], booms: [], bubbles: [], banners: [], shakeAt: -Infinity });

/** Âm thanh theo thay đổi pha */
function phaseSound(prev: RoomView | null, room: RoomView) {
  if (!prev || prev.phase === room.phase) return;
  if (room.phase === 'play') sfx.start();
  else if (room.phase === 'levelEnd') (room.result?.passed === false ? sfx.lose : sfx.win)();
}

/** Tiếng "keng" khi móc của ai đó vừa chạm vào món */
function clawSound(prev: RoomView | null, room: RoomView) {
  for (const p of room.players) {
    const before = prev?.players.find((x) => x.id === p.id);
    if (before?.claw.state === 'extend' && p.claw.state === 'retract' && p.claw.itemId !== null) sfx.clank();
  }
}

function cashText(fx: Extract<Fx, { kind: 'cash' }>): { text: string; color: string } {
  if (fx.note) return { text: fx.note, color: '#9b2fd1' };
  return { text: `+$${fx.amount}`, color: fx.amount >= 100 ? '#14a03c' : '#6b6878' };
}

function applyFx(effects: Effects, fx: Fx, room: RoomView | null) {
  const now = performance.now();
  if (fx.kind === 'banner') {
    sfx.banner();
    effects.banners.push({ id: ++seq, text: fx.text, color: fx.color, born: now });
    return;
  }
  if (fx.kind === 'quake') {
    sfx.boom();
    buzz(300);
    effects.shakeAt = now;
    return;
  }
  if (fx.kind === 'boom') {
    sfx.boom();
    effects.booms.push({ id: ++seq, x: fx.x, y: fx.y, r: fx.r, born: now });
    return;
  }
  const hero = room?.players.find((p) => p.id === fx.by)?.hero ?? 'bubu';
  const { x, y } = cashAnchor(hero);
  const { text, color } = cashText(fx);
  if (fx.amount >= 30 || fx.note) sfx.cash(fx.amount >= 250);
  else sfx.meh();
  effects.floats.push({ id: ++seq, text, color, x, y, born: now });
}

function reduce(s: GameState, m: ServerMsg): GameState {
  switch (m.t) {
    case 'welcome':
      return { ...s, you: m.you, room: m.room, offset: m.room.now - Date.now(), error: null };
    case 'room':
      phaseSound(s.room, m.room);
      clawSound(s.room, m.room);
      return { ...s, room: m.room, offset: nextOffset(s.offset, m.room.now - Date.now()) };
    case 'notice':
      return { ...s, notice: { id: ++seq, text: m.text } };
    case 'error':
      return { ...s, error: m.message };
    default:
      return s;
  }
}

/**
 * Ước lượng giờ server. Tin đến càng chậm thì ước lượng càng thấp hơn thực tế,
 * nên giữ giá trị lớn nhất (ít trễ nhất) để móc câu không bị giật. Lệch hẳn (>1 giây) thì lấy lại từ đầu.
 */
function nextOffset(prev: number, sample: number): number {
  return Math.abs(sample - prev) > 1000 ? sample : Math.max(prev, sample);
}

function myPlayer(s: GameState): PlayerView | null {
  return s.room?.players.find((p) => p.id === s.you) ?? null;
}

export function useGame(code: string, create: boolean, name: string) {
  const [state, setState] = useState<GameState>(initial);
  const connRef = useRef<Connection | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const effects = useRef<Effects>(newEffects());
  const nameRef = useRef(name);
  nameRef.current = name;
  /** Giờ server lúc mình bấm thả móc, khi server chưa xác nhận */
  const pendingFire = useRef<number | null>(null);

  useEffect(() => {
    setState(initial);
    effects.current = newEffects();
    pendingFire.current = null;
    const keepFire = (room: RoomView): RoomView => {
      const at = pendingFire.current;
      const held = at === null ? null : holdPrediction(room, stateRef.current.you, at);
      if (!held) pendingFire.current = null;
      return held ?? room;
    };
    const onMessage = (m: ServerMsg) => {
      if (m.t === 'fx') return applyFx(effects.current, m.fx, stateRef.current.room);
      if (m.t === 'react') return addBubble(effects.current, stateRef.current.room, m.from, m.emoji);
      const msg = m.t === 'room' ? { ...m, room: keepFire(m.room) } : m;
      setState((s) => reduce(s, msg));
    };
    const conn = new Connection(
      wsUrl(code),
      () => ({ t: 'hello', playerId: getPlayerId(), name: nameRef.current, create }),
      onMessage,
      (status) => setState((s) => ({ ...s, status })),
    );
    connRef.current = conn;
    conn.connect();
    return () => {
      conn.close();
      connRef.current = null;
    };
  }, [code, create]);

  const send = useCallback((msg: ClientMsg) => connRef.current?.send(msg), []);

  const fire = useCallback(() => {
    const s = stateRef.current;
    const me = myPlayer(s);
    if (s.room?.phase !== 'play' || !me || me.claw.state !== 'swing') return;
    const at = Date.now() + s.offset;
    sfx.fire();
    buzz();
    send({ t: 'fire', at });
    pendingFire.current = at;
    setState((cur) => (cur.room ? { ...cur, room: predictFire(cur.room, me, at) } : cur));
  }, [send]);

  const actions = useMemo(
    () => ({
      fire,
      dynamite: () => send({ t: 'dynamite' }),
      setMode: (mode: Mode) => send({ t: 'mode', mode }),
      setTeamwork: (on: boolean) => send({ t: 'teamwork', on }),
      swap: () => send({ t: 'swap' }),
      pick: (hero: Hero, skin: number) => send({ t: 'pick', hero, skin }),
      start: () => send({ t: 'start' }),
      toLobby: () => send({ t: 'lobby' }),
      buy: (key: ShopKey) => {
        sfx.buy();
        send({ t: 'buy', key });
      },
      ready: () => send({ t: 'ready' }),
      react: (emoji: string) => send({ t: 'react', emoji }),
    }),
    [send, fire],
  );

  return { state, actions, effects };
}

function addBubble(effects: Effects, room: RoomView | null, from: string, emoji: string) {
  const hero = room?.players.find((p) => p.id === from)?.hero;
  if (!hero) return;
  sfx.pop();
  effects.bubbles = effects.bubbles.filter((b) => b.hero !== hero);
  effects.bubbles.push({ id: ++seq, hero, emoji, born: performance.now() });
}

export type GameActions = ReturnType<typeof useGame>['actions'];
