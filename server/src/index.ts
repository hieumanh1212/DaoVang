import { DurableObject } from 'cloudflare:workers';
import { ROOM_CODE_RE, type ClientMsg, type ServerMsg } from '../../shared/protocol';
import { Game } from './game';

export interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  /** Danh sách origin được phép, cách nhau bởi dấu phẩy. Để trống = cho phép tất cả. */
  ALLOWED_ORIGINS?: string;
}

const IDLE_LIMIT = 30 * 60_000; // đóng phòng nếu 30 phút không ai làm gì

function checkUpgrade(req: Request, env: Env, code: string): Response | null {
  if (!ROOM_CODE_RE.test(code)) return new Response('Mã phòng không hợp lệ', { status: 400 });
  if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
    return new Response('Cần kết nối WebSocket', { status: 426 });
  }
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.get('Origin') ?? '';
  if (allowed.length && !allowed.includes(origin)) return new Response('Origin không được phép', { status: 403 });
  return null;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      const code = (url.searchParams.get('room') ?? '').toUpperCase();
      const bad = checkUpgrade(req, env, code);
      if (bad) return bad;
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      return stub.fetch(req);
    }
    return new Response('Đào Vàng server đang chạy ✔', {
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  },
} satisfies ExportedHandler<Env>;

function parseMsg(data: unknown): ClientMsg | null {
  if (typeof data !== 'string' || data.length > 8_000) return null;
  try {
    const msg = JSON.parse(data);
    return msg && typeof msg === 'object' ? msg : null;
  } catch {
    return null;
  }
}

function safeClose(ws: WebSocket | undefined, code: number, reason: string, msg?: ServerMsg) {
  try {
    if (msg) ws?.send(JSON.stringify(msg));
    ws?.close(code, reason);
  } catch { /* đã đóng */ }
}

/** Mỗi phòng chơi là một Durable Object */
export class Room extends DurableObject<Env> {
  private game: Game | null = null;
  private sockets = new Map<string, WebSocket>();
  private lastActivity = Date.now();
  private idleTimer: ReturnType<typeof setInterval> | null = null;

  async fetch(req: Request): Promise<Response> {
    const code = (new URL(req.url).searchParams.get('room') ?? '').toUpperCase();
    const game = (this.game ??= new Game(code, { send: (id, msg) => this.send(id, msg) }));

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.startIdleCheck();

    let playerId: string | null = null;

    server.addEventListener('message', (ev) => {
      const msg = parseMsg(ev.data);
      if (!msg || msg.t === 'ping') return;
      this.lastActivity = Date.now();
      if (playerId) game.handle(playerId, msg);
      else playerId = this.hello(game, server, msg);
    });

    const onClose = () => {
      if (playerId && this.sockets.get(playerId) === server) {
        this.sockets.delete(playerId);
        game.disconnect(playerId);
      }
      if (this.sockets.size === 0) this.stopIdleCheck();
    };
    server.addEventListener('close', onClose);
    server.addEventListener('error', onClose);

    return new Response(null, { status: 101, webSocket: client });
  }

  /** Tin đầu tiên phải là 'hello'. Trả về id người chơi nếu được nhận vào phòng. */
  private hello(game: Game, ws: WebSocket, msg: ClientMsg): string | null {
    if (msg.t !== 'hello' || typeof msg.playerId !== 'string' || !msg.playerId) {
      safeClose(ws, 4000, 'hello required');
      return null;
    }
    const id = msg.playerId.slice(0, 64);
    const old = this.sockets.get(id);
    if (old && old !== ws) {
      safeClose(old, 4002, 'replaced', { t: 'error', code: 'replaced', message: 'Bạn đã mở phòng này ở tab khác.' });
    }
    this.sockets.set(id, ws);
    if (game.join(id, msg.name, !!msg.create)) return id;
    this.sockets.delete(id);
    safeClose(ws, 4001, 'rejected');
    return null;
  }

  private send(id: string, msg: ServerMsg) {
    try {
      this.sockets.get(id)?.send(JSON.stringify(msg));
    } catch {
      /* socket đã đóng */
    }
  }

  private startIdleCheck() {
    if (this.idleTimer) return;
    this.idleTimer = setInterval(() => {
      if (Date.now() - this.lastActivity >= IDLE_LIMIT) this.closeIdle();
    }, 60_000);
  }

  private closeIdle() {
    const msg: ServerMsg = { t: 'error', code: 'not_found', message: 'Phòng đã đóng vì lâu không hoạt động.' };
    for (const ws of this.sockets.values()) safeClose(ws, 4004, 'idle', msg);
    this.sockets.clear();
    this.game?.dispose();
    this.game = null;
    this.stopIdleCheck();
  }

  private stopIdleCheck() {
    if (this.idleTimer) clearInterval(this.idleTimer);
    this.idleTimer = null;
  }
}
