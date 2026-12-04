import { SHOP } from '../../../shared/items';
import type { PlayerView, RoomView, ShopOffer } from '../../../shared/protocol';
import { SPECIAL_INFO, questOk, questText } from '../lib/levelInfo';
import { HERO_NAME } from '../lib/sprites';
import type { GameActions } from '../lib/useGame';
import { useSecondsLeft } from './Hud';

function SpecialNote({ room }: { room: RoomView }) {
  if (!room.special) return null;
  const s = SPECIAL_INFO[room.special];
  return (
    <p className="special-note">
      <b>{s.emoji} Màn đặc biệt: {s.name}</b>
      <br />
      {s.desc}
    </p>
  );
}

export function IntroOverlay({ room }: { room: RoomView }) {
  return (
    <div className="overlay">
      <div className="overlay-card pop-in">
        <div className="overlay-big">Màn {room.level}</div>
        <SpecialNote room={room} />
        {room.mode === 'coop' ? (
          <p>🎯 Mục tiêu: <b>${room.target}</b> (cần đào thêm ${room.target - room.teamMoney})</p>
        ) : (
          <p>⚔️ Ai nhanh tay hơn nào!</p>
        )}
        {room.quest && <p>⭐ Nhiệm vụ phụ: <b>{questText(room.quest)}</b> → thưởng ${room.quest.reward}</p>}
        <p className="muted small">Space / ↓ / chạm để thả móc · ↑ để dùng 🧨</p>
      </div>
    </div>
  );
}

function levelTitle(room: RoomView): string {
  if (room.result?.passed === false) return '😭 Chưa đạt mục tiêu…';
  if (room.result?.passed) return '🎉 Qua màn!';
  return `🏁 Hết màn ${room.level}`;
}

export function LevelEndOverlay({ room }: { room: RoomView }) {
  const players = [...room.players].sort((a, b) => b.levelGain - a.levelGain);
  return (
    <div className="overlay">
      <div className="overlay-card pop-in">
        <div className="overlay-big">{levelTitle(room)}</div>
        <ul className="gain-list">
          {players.map((p) => (
            <li key={p.id}>
              <span>{HERO_NAME[p.hero]} · {p.name}</span>
              <b>+${p.levelGain}</b>
            </li>
          ))}
        </ul>
        {room.quest && <p>{questOk(room.quest) ? '✅' : '❌'} Nhiệm vụ phụ: {questText(room.quest)}</p>}
        {room.mode === 'coop' && <p>Túi chung: <b>${room.teamMoney}</b> / ${room.target}</p>}
      </div>
    </div>
  );
}

interface ShopProps {
  room: RoomView;
  you: string | null;
  offset: number;
  actions: GameActions;
}

function wallet(room: RoomView, me: PlayerView): number {
  return room.mode === 'coop' ? room.teamMoney : me.money;
}

function ShopItem({ offer, me, money, onBuy }: { offer: ShopOffer; me: PlayerView; money: number; onBuy: () => void }) {
  const spec = SHOP[offer.key];
  const bought = me.bought.includes(offer.key);
  return (
    <button className={`shop-item ${bought ? 'bought' : ''}`} disabled={bought || money < offer.price} onClick={onBuy}>
      <span className="shop-emoji">{spec.emoji}</span>
      <b>{spec.name}</b>
      <small>{spec.desc}</small>
      <span className="price">{bought ? '✔ Đã mua' : `$${offer.price}`}</span>
    </button>
  );
}

export function ShopOverlay({ room, you, offset, actions }: ShopProps) {
  const left = useSecondsLeft(room.endsAt, offset);
  const me = room.players.find((p) => p.id === you);
  if (!me || !room.shop) return null;
  const money = wallet(room, me);
  const other = room.players.find((p) => p.id !== you);
  return (
    <div className="overlay shop-layer">
      <div className="overlay-card shop pop-in">
        <div className="overlay-big">🛒 Cửa hàng</div>
        <p className="muted small">
          {room.mode === 'coop' ? 'Tiền mua lấy từ túi chung' : 'Tiền mua lấy từ túi của bạn'}: <b>${money}</b> · Đồ có tác dụng ở màn {room.level + 1}
        </p>
        <div className="shop-grid">
          {room.shop.map((o) => (
            <ShopItem key={o.key} offer={o} me={me} money={money} onBuy={() => actions.buy(o.key)} />
          ))}
        </div>
        <button className={`btn big ${me.ready ? '' : 'primary'}`} onClick={actions.ready}>
          {me.ready ? `⏳ Chờ ${other?.name ?? 'bạn'}… (bấm để huỷ)` : `▶ Sẵn sàng (${left}s)`}
        </button>
        {other?.ready && !me.ready && <p className="muted small">{other.name} đã sẵn sàng rồi đó!</p>}
      </div>
    </div>
  );
}
