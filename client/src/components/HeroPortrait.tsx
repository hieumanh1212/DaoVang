import { useEffect, useRef, useState } from 'react';
import type { Hero } from '../../../shared/protocol';
import { drawBear } from '../lib/shapes';
import { HERO_NAME, portraitUrl } from '../lib/sprites';

/** Gấu vẽ bằng code khi thư mục ảnh còn trống */
function BearCanvas({ hero }: { hero: Hero }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 120, 120);
    drawBear(ctx, hero, 60, 116, 108);
  }, [hero]);
  return <canvas ref={ref} width={120} height={120} />;
}

export function HeroPortrait({ hero, skin = 0, small }: { hero: Hero; skin?: number; small?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void portraitUrl(hero, skin).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [hero, skin]);
  return (
    <span className={`hero-portrait ${small ? 'small' : ''}`} title={HERO_NAME[hero]}>
      {url ? <img src={url} alt={HERO_NAME[hero]} /> : <BearCanvas hero={hero} />}
    </span>
  );
}
