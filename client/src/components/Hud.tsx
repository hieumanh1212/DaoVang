import { useEffect, useState } from 'react';
import type { PlayerView, RoomView } from '../../../shared/protocol';
import { SPECIAL_INFO, questLabel, questText } from '../lib/levelInfo';
import { sfx } from '../lib/sfx';
import { HERO_NAME } from '../lib/sprites';

/** Số giây còn lại của pha hiện tại, tự cập nhật */
export function useSecondsLeft(endsAt: number, offset: number): number {
  const calc = () => (endsAt ? Math.max(0, Math.ceil((endsAt - Date.now() - offset) / 1000)) : 0);
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    setLeft(calc());
    const id = setInterval(() => setLeft(calc()), 250);
    return () => clearInterval(id);
  }, [endsAt, offset]);
  return left;
}

function Timer({ room, offset }: { room: RoomView; offset: number }) {
  const left = useSecondsLeft(room.phase === 'play' ? room.endsAt : 0, offset);
  const hurry = room.phase === 'play' && left <= 10;
  useEffect(() => {
    if (hurry && left > 0) sfx.tick();
  }, [hurry, left]);
  return (
    <div className={`hud-box timer ${hurry ? 'hurry' : ''}`}>
      <span>Giờ</span>
      <b>{room.phase === 'play' ? left : '–'}</b>
    </div>
  );
}

function PlayerMoney({ p, you }: { p: PlayerView; you: string | null }) {
  return (
    <div className={`hud-box player ${p.id === you ? 'me' : ''}`}>
      <span>
        {HERO_NAME[p.hero]}
        {!p.connected && ' 📵'}
      </span>
      <b>${p.money}</b>
    </div>
  );
}

function CoopMoney({ room }: { room: RoomView }) {
  return (
    <>
      <div className="hud-box money">
        <span>Đạt</span>
        <b className={room.teamMoney >= room.target ? 'ok' : ''}>${room.teamMoney}</b>
      </div>
      <div className="hud-box target">
        <span>Cần</span>
        <b>${room.target}</b>
      </div>
    </>
  );
}

function QuestBox({ room }: { room: RoomView }) {
  const q = room.quest;
  if (!q) return null;
  return (
    <div className="hud-box quest" title={`Nhiệm vụ: ${questText(q)} (+$${q.reward})`}>
      <span>Nhiệm vụ</span>
      <b>{questLabel(q)}</b>
    </div>
  );
}

function LevelBox({ room }: { room: RoomView }) {
  const special = room.special ? SPECIAL_INFO[room.special] : null;
  return (
    <div className={`hud-box level ${special ? 'special' : ''}`} title={special?.name}>
      <span>{special ? special.emoji : 'Màn'}</span>
      <b>{room.level}{room.levels ? `/${room.levels}` : ''}</b>
    </div>
  );
}

/** Bảng điểm nằm đè lên dải vàng phía trên bãi đào: trái là tiền, phải là giờ và màn */
export function Hud({ room, you, offset }: { room: RoomView; you: string | null; offset: number }) {
  const players = [...room.players].sort((a, b) => a.hero.localeCompare(b.hero));
  return (
    <div className="hud">
      <div className="hud-side">
        {room.mode === 'coop' ? <CoopMoney room={room} /> : players.map((p) => <PlayerMoney key={p.id} p={p} you={you} />)}
      </div>
      <div className="hud-side right">
        <QuestBox room={room} />
        <Timer room={room} offset={offset} />
        <LevelBox room={room} />
      </div>
    </div>
  );
}
