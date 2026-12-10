// Courbe de poids : axe du temps lisible, axe des kg, lecture au doigt (date + poids).
import { useEffect, useRef, useState } from 'preact/hooks';
import { fmtNum, fromKey, toKey, addDays, mondayOf } from '../logic.js';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const DAY_MS = 86400000;

const t = (key) => fromKey(key).getTime();

export function fmtPointDate(key) {
  const d = fromKey(key);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Graduations du temps adaptées à la période affichée */
function timeTicks(k0, k1, width) {
  const span = (t(k1) - t(k0)) / DAY_MS;
  const maxTicks = Math.max(2, Math.floor(width / 70));
  const ticks = [];
  if (span <= 70) {
    // semaines (lundis), en sautant si trop serré
    const step = Math.max(1, Math.ceil(span / 7 / maxTicks));
    for (let k = mondayOf(addDays(k0, 6)), i = 0; k <= k1; k = addDays(k, 7), i++) {
      if (i % step === 0) { const d = fromKey(k); ticks.push({ key: k, label: `${d.getDate()} ${MONTHS[d.getMonth()]}`, major: d.getDate() <= 7 }); }
    }
  } else {
    const months = span / 30.4;
    const steps = [1, 2, 3, 6, 12];
    const step = steps.find((s) => months / s <= maxTicks) || 24;
    const d0 = fromKey(k0);
    let d = new Date(d0.getFullYear(), d0.getMonth() + 1, 1, 12);
    while (toKey(d) <= k1) {
      if (d.getMonth() % step === 0 || step === 1) {
        const jan = d.getMonth() === 0;
        ticks.push({ key: toKey(d), label: jan || step >= 12 ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : MONTHS[d.getMonth()], major: jan });
      }
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12);
    }
  }
  return ticks;
}

function kgTicks(min, max, height) {
  const range = max - min;
  const target = Math.max(2, Math.floor(height / 40));
  const step = [0.5, 1, 2, 5, 10, 20].find((s) => range / s <= target) || 50;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 10) / 10);
  return { step, ticks: out };
}

export function WeightChart({ points, target, height = 200, fullscreen = false, from, to }) {
  const box = useRef(null);
  const [width, setWidth] = useState(320);
  const [active, setActive] = useState(null);

  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(200, Math.floor(e.contentRect.width))));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => setActive(null), [points.length, from, to]);

  if (points.length < 2) {
    return <div ref={box} class="small muted" style="padding: 20px 0">La courbe apparaîtra dès 2 pesées sur la période.</div>;
  }

  const L = 40, R = 12, T = 12, B = 30;
  const W = width, H = height;
  const k0 = from && from < points[0].key ? from : points[0].key;
  const k1 = to && to > points[points.length - 1].key ? to : points[points.length - 1].key;
  const kgs = points.map((p) => p.kg).concat(target ? [target] : []);
  let min = Math.min(...kgs), max = Math.max(...kgs);
  const pad = Math.max(0.5, (max - min) * 0.1);
  min -= pad; max += pad;
  const { ticks: yTicks } = kgTicks(min, max, H - T - B);
  const x = (key) => L + ((t(key) - t(k0)) / Math.max(DAY_MS, t(k1) - t(k0))) * (W - L - R);
  const y = (kg) => T + (1 - (kg - min) / (max - min)) * (H - T - B);
  const xTicks = timeTicks(k0, k1, W - L - R);
  const line = points.map((p) => `${x(p.key).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ');
  const showDots = points.length <= 60;

  const pick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = null, bd = Infinity;
    for (const p of points) { const d = Math.abs(x(p.key) - px); if (d < bd) { bd = d; best = p; } }
    setActive(best);
  };

  const a = active;
  const ax = a && x(a.key), ay = a && y(a.kg);
  const tipW = 150, tipX = a ? Math.min(Math.max(ax - tipW / 2, L), W - R - tipW) : 0;

  return (
    <div ref={box} style="width: 100%">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`Courbe du poids du ${fmtPointDate(points[0].key)} au ${fmtPointDate(points[points.length - 1].key)}, de ${fmtNum(points[0].kg)} à ${fmtNum(points[points.length - 1].kg)} kg`}
        style={`display: block; touch-action: ${fullscreen ? 'none' : 'pan-y'}; user-select: none; -webkit-user-select: none`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); pick(e); }}
        onPointerMove={(e) => { if (e.buttons || e.pointerType !== 'mouse' || fullscreen) pick(e); }}>
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#ECEEEA" />
            <text x={L - 6} y={y(v) + 4} font-size="11" text-anchor="end" fill="#4A5157">{fmtNum(v, v % 1 ? 1 : 0)}</text>
          </g>
        ))}
        {xTicks.map((tk) => (
          <g key={tk.key}>
            <line x1={x(tk.key)} x2={x(tk.key)} y1={T} y2={H - B} stroke={tk.major ? '#D9DDD6' : '#F0F1ED'} />
            <line x1={x(tk.key)} x2={x(tk.key)} y1={H - B} y2={H - B + 4} stroke="#9AA39C" />
            <text x={x(tk.key)} y={H - B + 17} font-size="11" text-anchor="middle" fill={tk.major ? '#15191C' : '#4A5157'} font-weight={tk.major ? 600 : 400}>{tk.label}</text>
          </g>
        ))}
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="#9AA39C" />
        {target && y(target) > T && y(target) < H - B && <>
          <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="#0B6B50" stroke-width="1.5" stroke-dasharray="5 4" />
          <text x={W - R - 2} y={y(target) - 5} text-anchor="end" font-size="11" fill="#0B6B50">objectif {fmtNum(target)} kg</text>
        </>}
        <polyline points={line} fill="none" stroke="#15191C" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
        {showDots && points.map((p) => <circle key={p.key} cx={x(p.key)} cy={y(p.kg)} r="2.5" fill="#15191C" />)}
        {!a && <circle cx={x(points[points.length - 1].key)} cy={y(points[points.length - 1].kg)} r="5" fill="#15191C" />}
        {a && <>
          <line x1={ax} x2={ax} y1={T} y2={H - B} stroke="#0B6B50" stroke-width="1.5" />
          <circle cx={ax} cy={ay} r="6" fill="#0B6B50" stroke="#fff" stroke-width="2" />
          <rect x={tipX} y={T} width={tipW} height="40" rx="8" fill="#15191C" />
          <text x={tipX + tipW / 2} y={T + 17} font-size="12" text-anchor="middle" fill="#fff">{fmtPointDate(a.key)}</text>
          <text x={tipX + tipW / 2} y={T + 33} font-size="13" font-weight="700" text-anchor="middle" fill="#fff">{fmtNum(a.kg)} kg</text>
        </>}
      </svg>
    </div>
  );
}

export const RANGES = [['1m', '1 mois', 31], ['3m', '3 mois', 92], ['6m', '6 mois', 183], ['1y', '1 an', 366], ['all', 'Tout', null]];

export function RangePills({ range, setRange }) {
  return (
    <div class="row" style="flex-wrap: wrap; gap: 6px">
      {RANGES.map(([id, label]) => (
        <button type="button" key={id} class="btn small" style={range === id ? 'background: var(--ink); color: #fff; border-color: var(--ink); border-radius: 999px' : 'border-radius: 999px'} aria-pressed={range === id} onClick={() => setRange(id)}>{label}</button>
      ))}
    </div>
  );
}

/** Vue plein écran : tourner le téléphone pour l'avoir en paysage */
export function WeightFullscreen({ list, target, today, range, setRange, onClose }) {
  const [vh, setVh] = useState(window.innerHeight);
  const [portrait, setPortrait] = useState(window.innerHeight > window.innerWidth);
  useEffect(() => {
    const on = () => { setVh(window.innerHeight); setPortrait(window.innerHeight > window.innerWidth); };
    addEventListener('resize', on);
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('resize', on); document.body.style.overflow = ''; };
  }, []);
  const days = RANGES.find((r) => r[0] === range)[2];
  const from = days ? addDays(today, -days) : null;
  const shown = from ? list.filter((w) => w.key >= from) : list;
  const chartH = Math.max(180, vh - (portrait ? 190 : 110));
  return (
    <div role="dialog" aria-modal="true" aria-label="Courbe du poids en plein écran"
      style="position: fixed; inset: 0; z-index: 50; background: #fff; padding: calc(10px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left)); display: flex; flex-direction: column; gap: 8px">
      <div class="between" style="flex-wrap: wrap; gap: 8px">
        <RangePills range={range} setRange={setRange} />
        <button type="button" class="btn small dark" onClick={onClose}>Fermer</button>
      </div>
      {portrait && <div class="tiny muted">Tourne ton téléphone pour voir la courbe en paysage. Fais glisser ton doigt sur la courbe pour lire la date et le poids.</div>}
      <WeightChart points={shown} target={target} height={chartH} fullscreen from={from} to={today} />
    </div>
  );
}
