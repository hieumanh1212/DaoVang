import { useState } from 'react';
import type { PlayerView, RoomView } from '../../../shared/protocol';
import { saveResult } from '../lib/records';
import { HERO_NAME } from '../lib/sprites';
import { HeroPortrait } from './HeroPortrait';

interface Props {
  room: RoomView;
  you: string | null;
  onRestart: () => void;
  onLobby: () => void;
}

function coopTitle(room: RoomView): string {
  const cleared = room.level - 1;
  if (cleared <= 0) return 'Ui, chưa qua nổi màn 1 😅';
  return `Hai bạn đã qua ${cleared} màn! 🏆`;
}

function versusTitle(sorted: PlayerView[], you: string | null): string {
  const [a, b] = sorted;
  if (!b || a.money === b.money) return 'Hoà nhau! 🤝';
  return a.id === you ? 'Bạn thắng rồi! 🏆' : `${a.name} thắng rồi! 🥲`;
}

export function GameOver({ room, you, onRestart, onLobby }: Props) {
  // Ghi kỷ lục 1 lần khi vừa hết ván
  const [broken] = useState(() => saveResult(room, you));
  const sorted = [...room.players].sort((a, b) => b.money - a.money);
  const isHost = you === room.hostId;
  const title = room.mode === 'coop' ? coopTitle(room) : versusTitle(sorted, you);
  return (
    <section className="panel game-over pop-in">
      <h2>{title}</h2>
      {broken.length > 0 && <p className="new-record pop-in">🏆 Kỷ lục mới!</p>}
      {room.mode === 'coop' && <p>Tổng tiền đào được: <b>${room.players.reduce((s, p) => s + p.money, 0)}</b></p>}
      <div className="podium">
        {sorted.map((p, i) => (
          <div key={p.id} className={`podium-slot ${i === 0 ? 'first' : ''}`}>
            <HeroPortrait hero={p.hero} skin={p.skin} small />
            <b>{HERO_NAME[p.hero]} · {p.name}</b>
            <span className="podium-money">${p.money}</span>
            {room.mode === 'coop' && <small className="muted">đóng góp</small>}
          </div>
        ))}
      </div>
      {isHost ? (
        <div className="row">
          <button className="btn primary big" onClick={onRestart}>🔁 Chơi lại</button>
          <button className="btn big" onClick={onLobby}>⛺ Về phòng chờ</button>
        </div>
      ) : (
        <p className="muted center">Chờ chủ phòng chọn chơi lại…</p>
      )}
    </section>
  );
}
