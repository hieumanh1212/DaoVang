// Phát hiện máy yếu để giảm hiệu ứng (thẻ <html class="lite">)
type NavigatorWithMemory = Navigator & { deviceMemory?: number };

function detectLowEnd(): boolean {
  const nav = navigator as NavigatorWithMemory;
  const cores = nav.hardwareConcurrency ?? 8;
  const memory = nav.deviceMemory ?? 8;
  return cores <= 4 || memory <= 2;
}

const lite = typeof navigator !== 'undefined' && detectLowEnd();

export const isLite = () => lite;

export function applyPerfMode() {
  if (lite) document.documentElement.classList.add('lite');
}

/** Rung nhẹ khi bấm (Android); máy không hỗ trợ thì bỏ qua */
export function buzz(ms = 15) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* bỏ qua */
  }
}
