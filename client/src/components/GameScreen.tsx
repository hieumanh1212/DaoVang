import { useEffect, useState } from 'react';
import { REACTIONS, type Phase, type RoomView } from '../../../shared/protocol';
import { useScreenMode, useWakeLock, type ScreenMode } from '../lib/screen';
import { isMuted, setMuted } from '../lib/sfx';
import { useGame, type GameActions, type GameState } from '../lib/useGame';
import { Field } from './Field';
import { GameOver } from './GameOver';
import { Hud } from './Hud';
import { Lobby } from './Lobby';
import { IntroOverlay, LevelEndOverlay, ShopOverlay } from './Overlays';

interface Props {
  code: string;
  create: boolean;
  name: string;
  onLeave: () => void;
}

type Effects = ReturnType<typeof useGame>['effects'];

const PLAY_PHASES: Phase[] = ['intro', 'play', 'levelEnd', 'shop'];

function Message({ children, onLeave, label }: { children: React.ReactNode; onLeave: () => void; label: string }) {
  return (
    <div className="center-screen">
      <div className="card">
        {children}
        <button className="btn primary" onClick={onLeave}>{label}</button>
      </div>
    </div>
  );
}

function MuteButton() {
  const [muted, setMutedState] = useState(isMuted());
  const toggle = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };
  return (
    <button className="icon-btn" onClick={toggle} title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}>
      {muted ? '🔇' : '🔊'}
    </button>
  );
}

function LeaveButton({ onLeave }: { onLeave: () => void }) {
  return (
    <button className="icon-btn" onClick={() => confirm('Rời khỏi phòng?') && onLeave()} title="Rời phòng">🚪</button>
  );
}

function RotateButton({ screen }: { screen: ScreenMode }) {
  if (!screen.touch) return null;
  return (
    <button className={`btn small rotate-btn ${screen.landscapeOn ? '' : 'primary'}`} onClick={screen.toggleLandscape}>
      {screen.landscapeOn ? '↩️ Màn dọc' : '🔄 Xoay ngang'}
    </button>
  );
}

function Topbar({ room, screen, onLeave }: { room: RoomView; screen: ScreenMode; onLeave: () => void }) {
  return (
    <header className="topbar">
      <button className="logo" onClick={() => confirm('Rời khỏi phòng?') && onLeave()} title="Rời phòng">
        ⛏️ <span>Đào Vàng</span>
      </button>
      <RotateButton screen={screen} />
      <div className="room-code" title="Mã phòng">#{room.code}</div>
      <MuteButton />
    </header>
  );
}

/** Thông báo nhỏ (ai vào/ra phòng, ai mua gì), tự ẩn */
function Toast({ notice }: { notice: GameState['notice'] }) {
  const [shown, setShown] = useState(notice);
  useEffect(() => {
    setShown(notice);
    const t = setTimeout(() => setShown(null), 3000);
    return () => clearTimeout(t);
  }, [notice]);
  return shown ? <div key={shown.id} className="toast">{shown.text}</div> : null;
}

/** Phím tắt: Space / ↓ thả móc, ↑ dùng thuốc nổ */
function keyAction(e: KeyboardEvent): 'fire' | 'dynamite' | null {
  if (e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT') return null;
  if (e.code === 'Space' || e.key === 'ArrowDown') return 'fire';
  return e.key === 'ArrowUp' ? 'dynamite' : null;
}

function useKeys(actions: GameActions) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = keyAction(e);
      if (!action) return;
      e.preventDefault();
      actions[action]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions]);
}

interface ControlsProps {
  state: GameState;
  actions: GameActions;
  screen: ScreenMode;
  onLeave: () => void;
}

/** Nút thuốc nổ + emoji. Màn ngang gọn: thành cột bên phải, kèm nút tắt tiếng / rời phòng. */
function Controls({ state, actions, screen, onLeave }: ControlsProps) {
  const me = state.room?.players.find((p) => p.id === state.you);
  const held = me?.claw.state === 'retract' ? state.room?.items.find((it) => it.id === me.claw.itemId) : undefined;
  const canBoom = !!me && me.dynamite > 0 && !!held && held.kind !== 'goldMega';
  return (
    <div className="controls">
      <button
        className={`btn dynamite-btn ${canBoom ? 'armed' : ''}`}
        disabled={!canBoom}
        onPointerDown={(e) => {
          e.preventDefault();
          actions.dynamite();
        }}
        title="Thuốc nổ (phím ↑)"
      >
        🧨 <span>× {me?.dynamite ?? 0}</span>
      </button>
      <div className="react-bar">
        {REACTIONS.map((e) => (
          <button key={e} className="react-btn" onClick={() => actions.react(e)}>{e}</button>
        ))}
      </div>
      {screen.compact && (
        <div className="side-tools">
          <RotateButton screen={screen} />
          <MuteButton />
          <LeaveButton onLeave={onLeave} />
        </div>
      )}
    </div>
  );
}

function PhaseOverlay({ state, actions }: { state: GameState; actions: GameActions }) {
  const room = state.room!;
  switch (room.phase) {
    case 'intro':
      return <IntroOverlay room={room} />;
    case 'levelEnd':
      return <LevelEndOverlay room={room} />;
    case 'shop':
      return <ShopOverlay room={room} you={state.you} offset={state.offset} actions={actions} />;
    default:
      return null;
  }
}

interface StageProps extends ControlsProps {
  effects: Effects;
}

function Stage({ state, actions, effects, screen, onLeave }: StageProps) {
  const room = state.room!;
  if (room.phase === 'lobby') {
    return (
      <Lobby
        room={room}
        you={state.you}
        onStart={actions.start}
        onMode={actions.setMode}
        onTeamwork={actions.setTeamwork}
        onSwap={actions.swap}
        onPick={actions.pick}
      />
    );
  }
  if (room.phase === 'gameOver') {
    return <GameOver room={room} you={state.you} onRestart={actions.start} onLobby={actions.toLobby} />;
  }
  return (
    <div className="play">
      <Field state={state} effects={effects} onFire={actions.fire}>
        <Hud room={room} you={state.you} offset={state.offset} />
        <PhaseOverlay state={state} actions={actions} />
      </Field>
      <Controls state={state} actions={actions} screen={screen} onLeave={onLeave} />
    </div>
  );
}

export function GameScreen({ code, create, name, onLeave }: Props) {
  const { state, actions, effects } = useGame(code, create, name);
  const { room, status, error } = state;
  const screen = useScreenMode();
  const playing = !!room && PLAY_PHASES.includes(room.phase);
  useKeys(actions);
  useWakeLock(playing);

  if (error) {
    return <Message onLeave={onLeave} label="Về trang chủ"><h2>😵 {error}</h2></Message>;
  }
  if (!room) {
    const text = status === 'reconnecting' ? 'Không kết nối được tới server, đang thử lại…' : 'Đang vào phòng…';
    return <Message onLeave={onLeave} label="Hủy"><div className="spinner" /><p>{text}</p></Message>;
  }

  const cls = ['game', playing && 'playing', screen.compact && 'compact'].filter(Boolean).join(' ');
  return (
    <div className={cls}>
      {!(playing && screen.compact) && <Topbar room={room} screen={screen} onLeave={onLeave} />}
      {status !== 'open' && <div className="net-banner">Mất kết nối, đang kết nối lại…</div>}
      <main className="stage">
        <Stage state={state} actions={actions} effects={effects} screen={screen} onLeave={onLeave} />
      </main>
      <Toast notice={state.notice} />
    </div>
  );
}
