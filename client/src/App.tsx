import { useEffect, useState } from 'react';
import { GameScreen } from './components/GameScreen';
import { Home } from './components/Home';
import { loadName, loadSession, saveName, saveSession, type Session } from './lib/identity';

function codeFromHash(): string | null {
  const m = location.hash.match(/^#\/?([A-Za-z0-9]{4,8})$/);
  return m ? m[1].toUpperCase() : null;
}

export default function App() {
  const [name, setName] = useState(loadName);
  const [hashCode, setHashCode] = useState(codeFromHash);
  const [session, setSession] = useState<Session | null>(() => {
    // Tải lại trang khi đang ở trong phòng → tự vào lại
    const s = loadSession();
    return s && codeFromHash() === s.code && loadName() ? s : null;
  });

  useEffect(() => {
    const onHash = () => {
      const code = codeFromHash();
      setHashCode(code);
      setSession((s) => (s && s.code !== code ? null : s));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const enter = (n: string, code: string, create: boolean) => {
    saveName(n);
    setName(n);
    const s = { code, create };
    saveSession(s);
    setSession(s);
    setHashCode(code);
    if (codeFromHash() !== code) location.hash = `/${code}`;
  };

  const leave = () => {
    saveSession(null);
    setSession(null);
    setHashCode(null);
    history.replaceState(null, '', location.pathname + location.search);
  };

  if (session) {
    return <GameScreen key={session.code} code={session.code} create={session.create} name={name} onLeave={leave} />;
  }
  return <Home name={name} invitedCode={hashCode} onEnter={enter} />;
}
