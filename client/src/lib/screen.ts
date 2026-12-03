// Chế độ màn hình cho điện thoại: xoay ngang (khoá hướng thật hoặc xoay bằng CSS), bố cục gọn, giữ màn hình sáng
import { useCallback, useEffect, useState } from 'react';

type OrientationLock = ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void };

const orientation = () => (typeof screen !== 'undefined' ? (screen.orientation as OrientationLock | undefined) : undefined);

export const isTouch = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

const viewport = () => ({ w: window.innerWidth, h: window.innerHeight });

/** Toàn màn hình + khoá ngang (Android Chrome). iPhone không hỗ trợ → trả về false. */
async function lockLandscape(): Promise<boolean> {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    await orientation()?.lock?.('landscape');
    return !!orientation()?.lock;
  } catch {
    return false;
  }
}

function unlockLandscape() {
  try {
    orientation()?.unlock?.();
  } catch {
    /* không hỗ trợ */
  }
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
}

export interface ScreenMode {
  /** Bố cục gọn cho màn hình ngang thấp (điện thoại xoay ngang) */
  compact: boolean;
  /** Đang bật chế độ xoay ngang (thật hoặc CSS) */
  landscapeOn: boolean;
  touch: boolean;
  toggleLandscape: () => void;
}

export function useScreenMode(): ScreenMode {
  const [vp, setVp] = useState(viewport);
  const [cssRotate, setCssRotate] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const onResize = () => setVp(viewport());
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('rotated', cssRotate);
    return () => document.documentElement.classList.remove('rotated');
  }, [cssRotate]);

  const landscapeOn = cssRotate || fullscreen;

  const toggleLandscape = useCallback(() => {
    if (landscapeOn) {
      setCssRotate(false);
      unlockLandscape();
      return;
    }
    // Khoá hướng thật không được (iPhone) → xoay giao diện bằng CSS
    void lockLandscape().then((ok) => !ok && setCssRotate(true));
  }, [landscapeOn]);

  const portrait = vp.h > vp.w;
  const compact = (!portrait && vp.h <= 520) || (cssRotate && portrait);
  return { compact, landscapeOn, touch: isTouch(), toggleLandscape };
}

type WakeLockNavigator = Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };

/** Giữ màn hình điện thoại không tự tắt khi đang chơi */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    const nav = navigator as WakeLockNavigator;
    if (!active || !nav.wakeLock) return;
    let lock: { release: () => Promise<void> } | null = null;
    const request = () => {
      if (document.visibilityState !== 'visible') return;
      nav.wakeLock!.request('screen').then((l) => { lock = l; }, () => undefined);
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      document.removeEventListener('visibilitychange', request);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}
