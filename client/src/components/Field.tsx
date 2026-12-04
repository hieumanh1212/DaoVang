import { useEffect, useRef, type MutableRefObject } from 'react';
import { WORLD } from '../../../shared/physics';
import { drawScene, pruneEffects, type Effects } from '../lib/draw';
import { isLite } from '../lib/perf';
import type { GameState } from '../lib/useGame';

interface Props {
  state: GameState;
  effects: MutableRefObject<Effects>;
  onFire: () => void;
  children?: React.ReactNode;
}

/** Điện thoại / máy tính bảng: giới hạn độ nét để vẽ nhanh hơn (màn hình nhỏ, khó thấy khác biệt) */
const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** Đặt kích thước canvas theo khung hiển thị (nét trên màn hình retina) */
function fitCanvas(canvas: HTMLCanvasElement): number {
  const dpr = Math.min(window.devicePixelRatio || 1, isLite() || TOUCH ? 1.5 : 2);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return w / WORLD.w;
}

export function Field({ state, effects, onFire, children }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const { room, you, offset } = stateRef.current;
      if (!canvas || !ctx || !room) return;
      const k = fitCanvas(canvas);
      const now = performance.now();
      pruneEffects(effects.current, now);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      drawScene(ctx, { room, you, t: Date.now() + offset, now, fx: effects.current });
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [effects]);

  return (
    <div className="field">
      <canvas
        ref={canvasRef}
        className="field-canvas"
        onPointerDown={(e) => {
          e.preventDefault();
          onFire();
        }}
      />
      {children}
    </div>
  );
}
