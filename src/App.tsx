import { useEffect } from 'react';
import { trip } from './lib/data';
import { HIGHLIGHT, useApp } from './lib/store';
import { AiDock } from './shared/chat';
import { Gate } from './shared/gate';
import Journal from './variants/journal';

export default function App() {
  const { user, isDark } = useApp();
  useEffect(() => { document.title = trip.trip.title || 'Trip Planner'; }, []);
  const style = { ['--hl' as any]: isDark ? HIGHLIGHT.inkDark : HIGHLIGHT.ink, ['--mark' as any]: isDark ? HIGHLIGHT.markDark : HIGHLIGHT.mark };
  return (
    <div className={`tp v-journal${isDark ? ' is-dark' : ''}`} style={style}>
      {user ? <><Journal /><AiDock /></> : <Gate />}
    </div>
  );
}
