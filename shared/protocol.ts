// Giao thức trao đổi giữa client và server (dùng chung cho cả 2 bên)

export type Phase = 'lobby' | 'intro' | 'play' | 'levelEnd' | 'shop' | 'gameOver';

/** coop: chung một túi tiền, cùng đạt mục tiêu từng màn · versus: ai đào được nhiều tiền hơn thì thắng */
export type Mode = 'coop' | 'versus';

/** Bubu đứng bên trái, Dudu đứng bên phải */
export type Hero = 'bubu' | 'dudu';
export const HEROES: Hero[] = ['bubu', 'dudu'];
/** Thứ tự nhận nhân vật khi vào phòng: chủ phòng là Dudu, người vào sau là Bubu */
export const JOIN_ORDER: Hero[] = ['dudu', 'bubu'];
/** Số thứ tự ảnh tối đa được chọn (ảnh trong thư mục bubu/, dudu/) */
export const MAX_SKIN = 99;

export type ItemKind =
  | 'goldS' | 'goldM' | 'goldL' | 'goldXL'
  | 'rockS' | 'rockL'
  | 'diamond' | 'bag' | 'tnt' | 'bone' | 'skull'
  /** Chuột chũi chạy qua lại (moleGem: ngậm kim cương) */
  | 'mole' | 'moleGem'
  /** Vàng siêu to: phải 2 móc cùng móc trúng mới kéo lên được (chỉ khi bật chế độ có nói chuyện) */
  | 'goldMega';

export type ShopKey = 'dynamite' | 'strength' | 'clover' | 'book' | 'polish' | 'curse';

/** Màn đặc biệt (mỗi 5 màn): kho báu, gió, đêm tối, động đất */
export type Special = 'treasure' | 'wind' | 'night' | 'quake';

/** Nhiệm vụ phụ của màn (chế độ Hợp sức) */
export type QuestKind = 'diamonds' | 'bigGold' | 'noRock';

export interface QuestView {
  kind: QuestKind;
  goal: number;
  progress: number;
  /** noRock: đã lỡ móc trúng đá */
  failed: boolean;
  /** Tiền thưởng khi hoàn thành (cộng lúc hết màn) */
  reward: number;
}

export const GAME = {
  /** Thời gian màn 1; mỗi màn sau bớt 1 giây, không ít hơn minLevelTime */
  levelTime: 60_000,
  minLevelTime: 45_000,
  /** Màn kho báu: toàn kim cương nhưng rất ít giờ */
  treasureTime: 20_000,
  /** Hai người móc trúng món giá trị cách nhau không quá bấy nhiêu ms → combo */
  comboWindow: 2_000,
  comboMult: 1.5,
  /** Vàng siêu to: móc đầu tiên giữ chờ móc thứ hai tối đa bấy nhiêu ms */
  megaWait: 1_500,
  introTime: 2_500,
  levelEndTime: 4_000,
  shopTime: 25_000,
  /** Số màn của chế độ Đối đầu */
  versusLevels: 5,
} as const;

export const LIMITS = {
  nameLength: 20,
  maxPlayers: 2,
  reconnectGrace: 30_000,
  reactCooldown: 400,
} as const;

/** Emoji được phép "nói" (hiện bong bóng trên đầu nhân vật) */
export const REACTIONS = ['😂', '😍', '😡', '😱', '👏', '💪', '🥲', '😘'] as const;

/** Trạng thái móc câu. Client tự nội suy vị trí theo thời gian (xem shared/physics.ts). */
export interface ClawView {
  /** hold: đang giữ cục vàng siêu to, chờ móc của bạn */
  state: 'swing' | 'extend' | 'hold' | 'retract';
  /** swing: lúc bắt đầu đung đưa · extend/retract: lúc bắt đầu đoạn chuyển động */
  at: number;
  /** Pha dao động tại thời điểm `at` (dùng khi swing) */
  phase: number;
  /** Góc cố định khi đang thả / kéo (radian, 0 = thẳng xuống) */
  angle: number;
  /** Độ dài dây tại thời điểm `at` */
  len: number;
  /** Tốc độ thay đổi độ dài dây (đơn vị/giây): dương = thả ra, âm = kéo về */
  speed: number;
  /** Lúc đoạn chuyển động hiện tại kết thúc */
  endsAt: number;
  /** Món đang bị kéo lên */
  itemId: number | null;
  /** Màn gió: móc đung đưa nhanh và không đều */
  wind: boolean;
}

/** Món chạy qua lại theo chiều ngang giữa from và to (toạ độ x), bắt đầu từ from lúc `at` */
export interface ItemMove {
  from: number;
  to: number;
  /** đơn vị/giây */
  speed: number;
  at: number;
}

export interface ItemView {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  r: number;
  /** Đang bị móc của ai giữ (đang thả tới hoặc đang kéo lên) */
  claimedBy: string | null;
  /** Món di chuyển (x tính theo shared/physics.ts itemX), null nếu nằm yên */
  move: ItemMove | null;
}

export interface Buffs {
  strength: boolean;
  clover: boolean;
  book: boolean;
  polish: boolean;
  /** Túi tham lam: tiền ×2 nhưng móc kéo chậm một nửa */
  curse: boolean;
}

export interface PlayerView {
  id: string;
  name: string;
  hero: Hero;
  /** Ảnh nhân vật đã chọn (số thứ tự trong thư mục, xếp theo tên file) */
  skin: number;
  connected: boolean;
  /** Đối đầu: tiền của mình · Hợp sức: tiền mình góp vào túi chung */
  money: number;
  /** Tiền kiếm được trong màn hiện tại */
  levelGain: number;
  dynamite: number;
  buffs: Buffs;
  /** Món đã mua ở cửa hàng hiện tại */
  bought: ShopKey[];
  /** Đã bấm "Sẵn sàng" ở cửa hàng */
  ready: boolean;
  claw: ClawView;
}

export interface ShopOffer {
  key: ShopKey;
  price: number;
}

export interface LevelResult {
  /** Hợp sức: có đạt mục tiêu không · Đối đầu: null */
  passed: boolean | null;
}

export interface RoomView {
  code: string;
  hostId: string | null;
  mode: Mode;
  phase: Phase;
  level: number;
  /** Đối đầu: tổng số màn · Hợp sức: 0 (chơi tới khi trượt) */
  levels: number;
  /** Hợp sức: mục tiêu tiền của màn hiện tại */
  target: number;
  /** Hợp sức: túi tiền chung */
  teamMoney: number;
  /** Bật các tính năng cần nói chuyện với nhau (vàng siêu to cần 2 móc, màn đêm tối) */
  teamwork: boolean;
  special: Special | null;
  /** Hợp sức: nhiệm vụ phụ của màn */
  quest: QuestView | null;
  players: PlayerView[];
  items: ItemView[];
  shop: ShopOffer[] | null;
  result: LevelResult | null;
  /** Thời điểm (giờ server) kết thúc pha hiện tại, 0 nếu không có */
  endsAt: number;
  /** Giờ server lúc gửi, để client bù lệch đồng hồ */
  now: number;
}

export type ErrorCode = 'not_found' | 'full' | 'replaced';

export type Fx =
  | { kind: 'cash'; by: string; amount: number; item: ItemKind; note: string | null }
  | { kind: 'boom'; x: number; y: number; r: number }
  /** Chữ lớn giữa màn hình: combo, nhiệm vụ, vàng siêu to… */
  | { kind: 'banner'; text: string; color: string }
  /** Động đất: rung màn hình */
  | { kind: 'quake' };

export type ClientMsg =
  | { t: 'hello'; playerId: string; name: string; create: boolean }
  | { t: 'mode'; mode: Mode }
  /** Chủ phòng bật / tắt các tính năng cần nói chuyện */
  | { t: 'teamwork'; on: boolean }
  | { t: 'swap' }
  /** Chọn nhân vật + ảnh trong phòng chờ (không được chọn nhân vật người kia đang giữ) */
  | { t: 'pick'; hero: Hero; skin: number }
  | { t: 'start' }
  | { t: 'lobby' }
  /** at: giờ server (ước lượng) lúc người chơi bấm thả móc */
  | { t: 'fire'; at: number }
  | { t: 'dynamite' }
  | { t: 'buy'; key: ShopKey }
  | { t: 'ready' }
  | { t: 'react'; emoji: string }
  | { t: 'ping' };

export type ServerMsg =
  | { t: 'welcome'; you: string; room: RoomView }
  | { t: 'room'; room: RoomView }
  | { t: 'fx'; fx: Fx }
  | { t: 'react'; from: string; emoji: string }
  | { t: 'notice'; text: string }
  | { t: 'error'; code: ErrorCode; message: string };

export const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
