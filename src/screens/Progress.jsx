import { useState } from 'preact/hooks';
import { weeklyProgress, monthlyProgress, avgOf, fmtNum } from '../logic.js';
import { useStore, useToday } from '../ui.jsx';

export function BilanTabs({ current }) {
  const tab = (id, label) => (
    <a href={'#/' + id} class="btn small" aria-current={current === id ? 'page' : undefined}
      style={current === id ? 'background: var(--ink); color: #fff; border-color: var(--ink); border-radius: 999px' : 'border-radius: 999px'}>{label}</a>
  );
  return <div class="row" style="gap: 6px">{tab('week', 'Semaine')}{tab('progress', 'Progrès')}</div>;
}

function Bars({ data, field, color = '#0B6B50', format = (v) => fmtNum(v, 0), label }) {
  const W = 340, H = 140, top = 16, bottom = 22;
  const vals = data.map((d) => d[field] ?? 0);
  const max = Math.max(1, ...vals);
  const bw = W / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={label}>
      {data.map((d, i) => {
        const v = d[field];
        const h = v ? ((H - top - bottom) * v) / max : 0;
        const x = i * bw + bw * 0.18;
        return (
          <g key={d.id}>
            <rect x={x} y={H - bottom - (v == null ? 3 : h)} width={bw * 0.64} height={v == null ? 3 : h} rx="2" fill={v == null ? '#D9DDD6' : color} />
            {v != null && v > 0 && <text x={x + bw * 0.32} y={H - bottom - h - 4} font-size="10" text-anchor="middle" fill="#15191C">{format(v)}</text>}
            {(data.length - 1 - i) % (data.length > 8 ? 3 : 1) === 0 &&
              <text x={x + bw * 0.32} y={H - 6} font-size="9.5" text-anchor="middle" fill="#4A5157">{d.label}</text>}
          </g>
        );
      })}
      <line x1="0" x2={W} y1={H - bottom} y2={H - bottom} stroke="#D9DDD6" />
    </svg>
  );
}

function Trend({ now, before, unit, digits = 1, title }) {
  let text = 'pas assez de données', color = 'var(--muted)';
  if (now != null && before != null && before > 0) {
    const pct = Math.round(((now - before) / before) * 100);
    if (pct <= -10) { text = `en baisse de ${-pct} %`; color = 'var(--orange-ink)'; }
    else if (pct >= 10) { text = `en hausse de ${pct} %`; color = 'var(--green)'; }
    else { text = 'stable'; color = 'var(--muted)'; }
  } else if (now != null && !before) {
    text = 'nouveau';
  }
  return (
    <div class="card kpi">
      <div class="small muted">{title}</div>
      <div class="v">{now == null ? '–' : `${fmtNum(now, digits)}${unit ? ' ' + unit : ''}`}</div>
      <div class="tiny" style={`color: ${color}; font-weight: 600`}>{text}</div>
      <div class="tiny muted">vs 4 semaines d'avant : {before == null ? '–' : fmtNum(before, digits)}</div>
    </div>
  );
}

export function Progress() {
  const data = useStore();
  const today = useToday();
  const [metric, setMetric] = useState('setsPerSession');
  const weeks = weeklyProgress(data.days, today.key, 12);
  const months = monthlyProgress(data.days, today.key, 12);
  const last4 = weeks.slice(-4), prev4 = weeks.slice(-8, -4);
  const sessionsNow = last4.reduce((a, w) => a + w.count, 0) / 4;
  const sessionsBefore = prev4.reduce((a, w) => a + w.count, 0) / 4;
  const total = weeks.reduce((a, w) => a + w.count, 0);
  const metrics = [
    ['setsPerSession', 'Séries par séance', '#15191C'],
    ['repsPerSession', 'Répétitions par séance', '#15191C'],
    ['cardioPerSession', 'Minutes de cardio par séance', '#1F4E8C']
  ];
  const m = metrics.find((x) => x[0] === metric);

  return (
    <div class="stack">
      <div class="between" style="flex-wrap: wrap"><h1>Progrès</h1><BilanTabs current="progress" /></div>

      {total === 0 && <div class="card small muted">Pas encore de séance enregistrée. Coche tes séances « fait » ou détaille tes exercices depuis l'écran Aujourd'hui : les courbes apparaîtront ici.</div>}

      <div class="kpis">
        <Trend title="Séances par semaine (4 dern. sem.)" now={sessionsNow} before={prev4.some((w) => w.count) ? sessionsBefore : null} />
        <Trend title="Séries par séance" now={avgOf(last4, 'setsPerSession')} before={avgOf(prev4, 'setsPerSession')} />
        <Trend title="Répétitions par séance" now={avgOf(last4, 'repsPerSession')} before={avgOf(prev4, 'repsPerSession')} digits={0} />
        <Trend title="Cardio par séance" now={avgOf(last4, 'cardioPerSession')} before={avgOf(prev4, 'cardioPerSession')} unit="min" digits={0} />
      </div>

      <div class="card stack-s">
        <h2>Séances par semaine</h2>
        <Bars data={weeks} field="count" label="Nombre de séances par semaine sur 12 semaines" />
      </div>

      <div class="card stack-s">
        <h2>Séances par mois</h2>
        <Bars data={months} field="count" label="Nombre de séances par mois sur 12 mois" />
      </div>

      <div class="card stack-s">
        <h2>Intensité des séances</h2>
        <div class="row" style="flex-wrap: wrap; gap: 6px">
          {metrics.map(([id, label]) => (
            <button type="button" key={id} class="btn small" aria-pressed={metric === id} style={metric === id ? 'background: var(--ink); color: #fff; border-color: var(--ink); border-radius: 999px' : 'border-radius: 999px'} onClick={() => setMetric(id)}>{label}</button>
          ))}
        </div>
        <Bars data={weeks} field={metric} color={m[2]} label={`${m[1]}, moyenne par semaine`} format={(v) => fmtNum(v, metric === 'setsPerSession' ? 1 : 0)} />
        <div class="tiny muted">Moyenne par semaine, calculée sur les séances dont tu as détaillé les exercices. Barre grise : aucune séance détaillée cette semaine-là.</div>
      </div>
    </div>
  );
}
