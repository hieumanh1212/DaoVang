/** Server socket đã deploy lên Cloudflare Workers (có thể ghi đè bằng biến VITE_SERVER_URL lúc build) */
const PRODUCTION_SERVER = 'wss://dao-vang-server.hieugartic.workers.dev';

/** Đang mở từ máy mình / mạng nội bộ (chạy start.bat) → dùng server wrangler dev local */
function isLocalHost(host: string): boolean {
  return !host || host === 'localhost' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
}

function serverBase(): string {
  const env = import.meta.env.VITE_SERVER_URL?.trim();
  if (env) return env.replace(/\/+$/, '').replace(/^http/, 'ws');
  // Chạy local: server wrangler dev ở cổng 8790 trên cùng máy
  if (isLocalHost(location.hostname)) return `ws://${location.hostname || 'localhost'}:8790`;
  return PRODUCTION_SERVER;
}

export const SERVER_URL = serverBase();

export const wsUrl = (code: string) => `${SERVER_URL}/ws?room=${encodeURIComponent(code)}`;

export const inviteLink = (code: string) =>
  `${location.origin}${location.pathname}${location.search}#/${code}`;
