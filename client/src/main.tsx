import { createRoot } from 'react-dom/client';
import App from './App';
import { applyPerfMode } from './lib/perf';
import { unlockAudio } from './lib/sfx';
import { loadSprites } from './lib/sprites';
import './styles.css';

applyPerfMode();
void loadSprites();
// iPhone/Android chỉ cho phát âm thanh sau lần chạm đầu tiên của người chơi
for (const ev of ['touchend', 'click', 'keydown'] as const) {
  window.addEventListener(ev, unlockAudio, { once: true, passive: true });
}

createRoot(document.getElementById('root')!).render(<App />);
