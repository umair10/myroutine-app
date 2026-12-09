// Petits composants et utilitaires partagés.
import { useEffect, useState, useSyncExternalStore } from 'preact/compat';
import { store } from './store.js';
import { toKey } from './logic.js';

export function useStore() {
  useSyncExternalStore((cb) => store.subscribe(cb), () => store.version || 0);
  return store.data;
}

export function useRoute() {
  const get = () => (location.hash.replace(/^#\/?/, '') || 'today').split('/');
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const on = () => { setRoute(get()); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const go = (path) => { location.hash = '#/' + path; };

/** Date du jour, mise à jour si l'app reste ouverte après minuit */
export function useToday() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    const vis = () => setNow(new Date());
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, []);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return { key: toKey(now), time: `${hh}:${mm}` };
}

let toastSetter = null;
export function toast(msg) { toastSetter?.(msg); }
export function Toast() {
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    toastSetter = setMsg;
    return () => { toastSetter = null; };
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  return msg ? <div class="toast" role="status">{msg}</div> : null;
}

export function scoreClass(score) {
  if (score == null) return '';
  return score >= 7 ? 'good' : score >= 4 ? 'mid' : 'bad';
}

export function Back({ to, label = 'Retour' }) {
  return (
    <a href={'#/' + to} class="icon-btn plain" aria-label={label}>
      <Icon name="back" />
    </a>
  );
}

const PATHS = {
  back: 'M15 5l-7 7 7 7',
  calendar: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',
  repeat: 'M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5M18 3v4h-4M6 21v-4h4',
  trend: 'M4 18l5-6 4 3 7-9',
  bars: 'M5 20V10M12 20V4M19 20v-7',
  dumbbell: 'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12',
  upload: 'M12 15V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  check: 'M5 12l5 5 9-10',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0'
};

export function Icon({ name, size = 22, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
