import { motion } from 'motion/react';
import { useState } from 'react';
import { artUrl, fmt, hasArt, trip } from '../lib/data';
import { useApp } from '../lib/store';
import { Icon } from './Icon';
import { CastleScene } from './scenes';

export function Gate({ className = '' }: { className?: string }) {
  const { signIn } = useApp();
  const [v, setV] = useState('');
  const [base, setBase] = useState<string | null>(trip.bases.length === 1 ? trip.bases[0].id : null);
  const [busy, setBusy] = useState(false);
  const n = Math.min(v.trim().length, 6);
  const ok = v.trim().length >= 6 && !!base;
  const start = trip.trip.start, end = trip.trip.end;
  const heroKey = trip.trip.heroArt || 'hero';
  return (
    <div className={'gate ' + className}>
      <CastleScene />
      <motion.form className="gate-card" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}
        onSubmit={async (e) => { e.preventDefault(); if (!ok) return; setBusy(true); await signIn(v, base!); }}>
        <div className="gate-hero">
          {hasArt(heroKey) && <motion.img src={artUrl(heroKey)!} alt={trip.trip.city} className="gate-art" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, delay: 0.1 }} />}
          <h1 className="gate-title">{trip.trip.title}</h1>
          <div className="gate-dates">
            <span className="gd"><small>{fmt.dow(start)}</small><b>{fmt.dayNum(start)}</b><small>{fmt.mon(start)}</small></span>
            <span className="gd-line"><Icon name="plane" size={16} /></span>
            <span className="gd"><small>{fmt.dow(end)}</small><b>{fmt.dayNum(end)}</b><small>{fmt.mon(end)}</small></span>
          </div>
        </div>
        <div className="gate-form">
          {trip.bases.length > 1 && (
            <>
              <div className="gate-label">Where are you travelling from?</div>
              <div className="gate-bases">
                {trip.bases.map((b) => (
                  <button type="button" key={b.id} className={base === b.id ? 'on' : ''} onClick={() => setBase(b.id)} aria-pressed={base === b.id}>
                    {b.name}{b.via ? <small> ({b.via})</small> : null}
                  </button>
                ))}
              </div>
            </>
          )}
          <label className="gate-label" htmlFor="pp">Passphrase</label>
          <input id="pp" type="password" autoComplete="current-password" value={v} onChange={(e) => setV(e.target.value)} placeholder="At least 6 characters" />
          <div className={'pp-meter' + (n >= 6 ? ' ok' : '')} aria-live="polite">
            <span className="pp-steps" aria-hidden>{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>
            <span className="pp-count">{n >= 6 ? <><Icon name="check" size={13} /> Long enough</> : `${n} of 6 characters`}</span>
          </div>
          <p className="gate-help">First time: pick any passphrase. Use the same one on your other devices to see your notes and chats there. Your notes and chats stay <span className="gate-private"><Icon name="lock" size={12} /> private</span>: only your passphrase opens them.</p>
          <button type="submit" disabled={!ok || busy}><Icon name="lock" size={16} /> {busy ? 'Opening…' : 'Open'}</button>
        </div>
      </motion.form>
    </div>
  );
}
