import { useEffect, useState } from 'react';
import { GAME, HEROES, type Hero, type Mode, type PlayerView, type RoomView } from '../../../shared/protocol';
import { inviteLink } from '../lib/config';
import { partnerOf, recordWith } from '../lib/records';
import { HERO_NAME, allPortraitUrls } from '../lib/sprites';
import { HeroPortrait } from './HeroPortrait';

interface Props {
  room: RoomView;
  you: string | null;
  onStart: () => void;
  onMode: (mode: Mode) => void;
  onTeamwork: (on: boolean) => void;
  onSwap: () => void;
  onPick: (hero: Hero, skin: number) => void;
}

const MODE_INFO: Record<Mode, { emoji: string; label: string; desc: string }> = {
  coop: { emoji: '🤝', label: 'Hợp sức', desc: 'Chung túi tiền, cùng vượt mục tiêu từng màn' },
  versus: { emoji: '⚔️', label: 'Đối đầu', desc: `${GAME.versusLevels} màn, ai đào nhiều tiền hơn thắng` },
};

function InviteBox({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = inviteLink(code);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      prompt('Sao chép link này gửi cho bạn:', link);
    }
  };
  return (
    <div className="invite">
      <div className="invite-title">📨 Rủ bạn vào đào vàng cùng</div>
      <div className="invite-row">
        <input readOnly value={link} onFocus={(e) => e.target.select()} />
        <button className="btn primary" onClick={copy}>{copied ? '✔ Đã chép' : '📋 Chép link'}</button>
      </div>
      <div className="muted small">hoặc đọc mã phòng: <b className="code">{code}</b></div>
    </div>
  );
}

function Team({ room, you, isHost, onSwap }: { room: RoomView; you: string | null; isHost: boolean; onSwap: () => void }) {
  return (
    <div className="team">
      {HEROES.map((hero) => {
        const p = room.players.find((x) => x.hero === hero);
        return (
          <div key={hero} className={`team-slot ${p ? '' : 'empty'}`}>
            <HeroPortrait hero={hero} skin={p?.skin ?? 0} />
            <b>{HERO_NAME[hero]}</b>
            <span className="muted small">{p ? `${p.name}${p.id === you ? ' (bạn)' : ''}` : 'đang chờ…'}</span>
          </div>
        );
      })}
      {isHost && room.players.length === 2 && (
        <button className="btn small swap-btn" onClick={onSwap} title="Đổi nhân vật cho nhau">⇄</button>
      )}
    </div>
  );
}

function useHeroUrls(hero: Hero): string[] {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    void allPortraitUrls(hero).then((u) => alive && setUrls(u));
    return () => {
      alive = false;
    };
  }, [hero]);
  return urls;
}

interface HeroSkinsProps {
  hero: Hero;
  me: PlayerView;
  owner: PlayerView | undefined;
  onPick: (hero: Hero, skin: number) => void;
}

/** Các ảnh của 1 nhân vật. Nhân vật người kia đang giữ thì bị khoá. */
function HeroSkins({ hero, me, owner, onPick }: HeroSkinsProps) {
  const urls = useHeroUrls(hero);
  const lockedBy = owner && owner.id !== me.id ? owner : null;
  const count = Math.max(1, urls.length);
  const selected = me.hero === hero ? me.skin % count : -1;
  return (
    <div className={`skin-row ${lockedBy ? 'locked' : ''}`}>
      <div className="skin-head">
        <b>{HERO_NAME[hero]}</b>
        {lockedBy && <small className="muted">🔒 {lockedBy.name} đã chọn</small>}
      </div>
      <div className="skin-grid">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            className={`skin ${i === selected ? 'active' : ''}`}
            disabled={!!lockedBy}
            onClick={() => onPick(hero, i)}
            title={`${HERO_NAME[hero]} ${i + 1}`}
          >
            {urls[i] ? <img src={urls[i]} alt={`${HERO_NAME[hero]} ${i + 1}`} /> : <HeroPortrait hero={hero} small />}
          </button>
        ))}
      </div>
    </div>
  );
}

function SkinPicker({ room, you, onPick }: { room: RoomView; you: string | null; onPick: HeroSkinsProps['onPick'] }) {
  const me = room.players.find((p) => p.id === you);
  if (!me) return null;
  return (
    <div className="skin-picker">
      <div className="invite-title">🎨 Chọn nhân vật và ảnh của bạn</div>
      {HEROES.map((hero) => (
        <HeroSkins key={hero} hero={hero} me={me} owner={room.players.find((p) => p.hero === hero)} onPick={onPick} />
      ))}
    </div>
  );
}

function ModePicker({ mode, editable, onMode }: { mode: Mode; editable: boolean; onMode: (m: Mode) => void }) {
  return (
    <div className="mode-picker" role="radiogroup" aria-label="Chế độ chơi">
      {(['coop', 'versus'] as Mode[]).map((m) => (
        <button
          key={m}
          role="radio"
          aria-checked={mode === m}
          className={`mode-card mode-${m} ${mode === m ? 'active' : ''}`}
          disabled={!editable && mode !== m}
          onClick={() => editable && onMode(m)}
        >
          <span className="mode-emoji">{MODE_INFO[m].emoji}</span>
          <b>{MODE_INFO[m].label}</b>
          <small>{MODE_INFO[m].desc}</small>
        </button>
      ))}
    </div>
  );
}

/** Tính năng cần nói chuyện với nhau (gọi điện / ngồi cạnh nhau): chủ phòng bật nếu nói chuyện được */
function TeamworkToggle({ on, editable, onChange }: { on: boolean; editable: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className={`teamwork ${on ? 'on' : ''} ${editable ? '' : 'readonly'}`}>
      <input type="checkbox" checked={on} disabled={!editable} onChange={(e) => onChange(e.target.checked)} />
      <span className="teamwork-text">
        <b>🎙️ Hai bạn nói chuyện được với nhau</b>
        <small>
          Bật khi đang gọi điện / ngồi cạnh nhau. Thêm <b>vàng siêu to 🤝</b> (Hợp sức: phải 2 móc cùng móc trúng mới kéo lên được)
          và màn <b>🌙 Đêm tối</b> (chỉ thấy quanh đầu móc, phải chỉ đường cho nhau).
        </small>
      </span>
    </label>
  );
}

function RecordLine({ room, you }: { room: RoomView; you: string | null }) {
  const partner = partnerOf(room, you);
  const best = partner ? recordWith(partner) : null;
  if (!partner || !best) return null;
  return (
    <p className="record-line">
      🏆 Kỷ lục với <b>{partner}</b>: Hợp sức qua <b>{best.coopLevel}</b> màn (${best.coopMoney}) · Đối đầu ${best.versusMoney}
    </p>
  );
}

function Rules({ mode }: { mode: Mode }) {
  return (
    <ul className="rules">
      <li>Móc câu tự đung đưa. Bấm <kbd>Space</kbd> / <kbd>↓</kbd> hoặc <b>chạm vào bãi đào</b> để thả móc.</li>
      <li>Vàng to, đá to kéo <b>rất chậm</b>. Kim cương nhỏ mà có võ 💎. Túi <b>?</b> thì hên xui.</li>
      <li>🧨 Đang kéo cục nặng? Bấm <kbd>↑</kbd> hoặc nút 🧨 cho nổ tung. Móc trúng thùng TNT thì nổ banh xung quanh!</li>
      <li>🐹 Chuột chũi chạy qua lại — con ngậm 💎 thì đáng giá lắm, canh cho trúng!</li>
      <li>Màn đầu {GAME.levelTime / 1000} giây, càng về sau càng ít giờ, đá càng nhiều, vàng càng sâu. Mỗi 5 màn có 1 <b>màn đặc biệt</b> (💰 kho báu, 🌪️ gió, 🪨 động đất…).</li>
      {mode === 'coop' ? (
        <li>🤝 Hai bạn <b>chung túi tiền</b>, phải đạt <b>mục tiêu</b> mới qua màn. Hai người móc trúng vàng liên tiếp (trong 2 giây) → <b>COMBO ×1.5</b>. Làm <b>nhiệm vụ phụ</b> để được thưởng thêm!</li>
      ) : (
        <li>⚔️ Mỗi người một túi. Sau {GAME.versusLevels} màn ai nhiều tiền hơn thắng. Nhanh tay giành vàng nha!</li>
      )}
    </ul>
  );
}

export function Lobby({ room, you, onStart, onMode, onTeamwork, onSwap, onPick }: Props) {
  const isHost = you === room.hostId;
  const ready = room.players.length === 2 && room.players.every((p) => p.connected);
  const host = room.players.find((p) => p.id === room.hostId);
  return (
    <section className="panel lobby">
      <h2>⛺ Phòng chờ</h2>
      {!ready && <InviteBox code={room.code} />}
      <Team room={room} you={you} isHost={isHost} onSwap={onSwap} />
      <SkinPicker room={room} you={you} onPick={onPick} />
      <ModePicker mode={room.mode} editable={isHost} onMode={onMode} />
      <TeamworkToggle on={room.teamwork} editable={isHost} onChange={onTeamwork} />
      <RecordLine room={room} you={you} />
      <Rules mode={room.mode} />
      {isHost ? (
        <button className="btn primary big" disabled={!ready} onClick={onStart}>
          {ready ? '⛏️ Bắt đầu đào!' : 'Chờ đủ 2 người…'}
        </button>
      ) : (
        <p className="muted center">Chờ {host?.name ?? 'chủ phòng'} bấm bắt đầu… 🥁</p>
      )}
    </section>
  );
}
