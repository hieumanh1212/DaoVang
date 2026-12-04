// Chữ hiển thị cho màn đặc biệt và nhiệm vụ phụ
import type { QuestView, Special } from '../../../shared/protocol';

export const SPECIAL_INFO: Record<Special, { emoji: string; name: string; desc: string }> = {
  treasure: { emoji: '💰', name: 'Kho báu', desc: 'Toàn kim cương nhưng chỉ có 20 giây — nhanh tay lên!' },
  wind: { emoji: '🌪️', name: 'Gió lớn', desc: 'Móc đung đưa nhanh và không đều, canh cho kỹ.' },
  night: { emoji: '🌙', name: 'Đêm tối', desc: 'Chỉ thấy quanh đầu móc. Móc của bạn soi đường cho người kia!' },
  quake: { emoji: '🪨', name: 'Động đất', desc: 'Giữa màn mọi thứ dưới đất sẽ đổi chỗ.' },
};

/** Mô tả ngắn nhiệm vụ (hiện trên bảng điểm) */
export function questLabel(q: QuestView): string {
  if (q.kind === 'diamonds') return `💎 ${q.progress}/${q.goal}`;
  if (q.kind === 'bigGold') return `🟡 ${q.progress}/${q.goal}`;
  return q.failed ? 'Né đá ✖' : 'Né đá ✔';
}

/** Mô tả đầy đủ nhiệm vụ (hiện lúc vào màn) */
export function questText(q: QuestView): string {
  if (q.kind === 'diamonds') return `Lấy ${q.goal} kim cương 💎`;
  if (q.kind === 'bigGold') return `Lấy ${q.goal} cục vàng to 🟡`;
  return 'Không móc trúng cục đá nào 🪨';
}

export const questOk = (q: QuestView) => (q.kind === 'noRock' ? !q.failed : q.progress >= q.goal);
