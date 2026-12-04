// Dự đoán móc câu ngay trên máy mình để bấm là thấy dây thả ra, không phải chờ mạng
import { CLAW, PIVOTS, dirOf, rayToWall, swingAngle, swingPhase } from '../../../shared/physics';
import type { PlayerView, RoomView } from '../../../shared/protocol';

/** Dự đoán ngay trên máy mình: móc thả ra luôn, không chờ server (server sẽ gửi kết quả chính xác sau) */
export function predictFire(room: RoomView, me: PlayerView, at: number): RoomView {
  const phase = swingPhase(me.claw, at);
  const angle = swingAngle(phase, me.claw.wind);
  const wall = rayToWall(PIVOTS[me.hero], dirOf(angle));
  const endsAt = at + ((wall - CLAW.rest) / CLAW.extendSpeed) * 1000;
  const claw = { ...me.claw, state: 'extend' as const, at, phase, angle, len: CLAW.rest, speed: CLAW.extendSpeed, endsAt };
  return { ...room, players: room.players.map((p) => (p.id === me.id ? { ...p, claw } : p)) };
}

/** Chờ server xử lý lệnh thả móc tối đa bấy nhiêu ms, quá thì bỏ dự đoán */
const FIRE_WAIT = 3000;

/**
 * Tin phòng tới trước khi server kịp xử lý lệnh thả móc (vd: móc của người kia vừa đổi) vẫn ghi móc mình
 * đang đung đưa. Giữ nguyên dự đoán để dây không biến mất rồi thả lại ở hướng khác.
 * Trả về null khi server đã xử lý xong (hoặc chờ quá lâu) → bỏ dự đoán.
 */
export function holdPrediction(room: RoomView, you: string | null, at: number): RoomView | null {
  const me = room.players.find((p) => p.id === you);
  if (!me || room.phase !== 'play' || room.now - at > FIRE_WAIT) return null;
  const waiting = me.claw.state === 'swing' && me.claw.at < at;
  return waiting ? predictFire(room, me, at) : null;
}
