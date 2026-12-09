import { MEALS, QTYS, weekStats, sessionsOn, DAYS, isoDay, fromKey, addDays, mondayOf, fmtNum, weightList } from '../logic.js';
import { useStore, useToday, scoreClass, Icon } from '../ui.jsx';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function csvEscape(v) {
  const s = v == null ? '' : String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportCsv(data) {
  const routines = Object.values(data.routines);
  const lines = [['date', 'type', 'element', 'quantite', 'note', 'sucre', 'friture', 'fait', 'poids_kg', 'commentaire'].join(';')];
  const keys = new Set([...Object.keys(data.days), ...Object.keys(data.weights)]);
  for (const key of [...keys].sort()) {
    const day = data.days[key] || {};
    for (const m of MEALS) {
      const meal = day.meals?.[m.id];
      if (meal?.qty) lines.push([key, 'repas', m.label, QTYS.find((q) => q.id === meal.qty)?.label, meal.score ?? '', meal.sugar || 0, meal.fried || 0, '', '', meal.comment || ''].map(csvEscape).join(';'));
    }
    for (const s of sessionsOn(routines, key)) {
      if (key in data.days || day.sessions) lines.push([key, 'seance', s.routine.name, '', '', '', '', day.sessions?.[s.id] ? 'oui' : 'non', '', ''].map(csvEscape).join(';'));
    }
    if (data.weights[key]) lines.push([key, 'poids', '', '', '', '', '', '', String(data.weights[key].kg).replace('.', ','), ''].join(';'));
  }
  const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `myroutine-export-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function Week({ dateKey }) {
  const data = useStore();
  const today = useToday();
  const ref = dateKey || today.key;
  const routines = Object.values(data.routines);
  const w = weekStats(data.days, routines, ref);
  const mon = mondayOf(ref);
  const sun = addDays(mon, 6);
  const max = data.profile.treatsMaxWeek;
  const weights = weightList(data.weights).filter((x) => x.key <= sun);
  const lastW = weights[weights.length - 1];
  const dm = fromKey(mon), ds = fromKey(sun);
  const title = dm.getMonth() === ds.getMonth()
    ? `Semaine du ${dm.getDate()} au ${ds.getDate()} ${MONTHS[ds.getMonth()]} ${ds.getFullYear()}`
    : `Semaine du ${dm.getDate()} ${MONTHS[dm.getMonth()]} au ${ds.getDate()} ${MONTHS[ds.getMonth()]} ${ds.getFullYear()}`;

  const sessionCell = (key) => {
    const list = sessionsOn(routines, key);
    if (!list.length) return <span class="cell none">—</span>;
    return list.map((s) => {
      const done = data.days[key]?.sessions?.[s.id];
      const past = key < today.key;
      const cls = done ? 'good' : past ? 'bad' : 'plan';
      return <div key={s.id} style="margin-bottom: 3px"><span class={'cell ' + cls}>{s.routine.name.split(' ')[0]} {done ? '· fait' : past ? '· raté' : s.slot.start}</span></div>;
    });
  };
  const mealCell = (key, m) => {
    const meal = data.days[key]?.meals?.[m.id];
    if (!meal?.qty) return key <= today.key ? <a href={`#/meal/${key}/${m.id}`} class="cell plan" style="text-decoration: none">à saisir</a> : <span class="cell none">—</span>;
    const q = QTYS.find((x) => x.id === meal.qty)?.short;
    return <a href={`#/meal/${key}/${m.id}`} class={'cell ' + (meal.score == null ? 'none' : scoreClass(meal.score))} style="text-decoration: none">{meal.score ?? '–'} · {q}</a>;
  };
  const treatCell = (key) => {
    let s = 0, f = 0;
    for (const m of MEALS) { const meal = data.days[key]?.meals?.[m.id]; s += meal?.sugar || 0; f += meal?.fried || 0; }
    if (!s && !f) return <span class="cell none">—</span>;
    return <span class="cell warn">{[s && `${s} sucré${s > 1 ? 's' : ''}`, f && `${f} frit.`].filter(Boolean).join(' · ')}</span>;
  };

  return (
    <div class="stack">
      <div class="between" style="flex-wrap: wrap">
        <div><div class="small muted">{title}</div><h1>Bilan de la semaine</h1></div>
        <div class="row">
          <a class="icon-btn" href={'#/week/' + addDays(mon, -7)} aria-label="Semaine précédente"><Icon name="left" /></a>
          <a class="icon-btn" href={'#/week/' + addDays(mon, 7)} aria-label="Semaine suivante"><Icon name="right" /></a>
          <button type="button" class="btn" onClick={() => exportCsv(data)}>Exporter CSV</button>
        </div>
      </div>

      <div class="kpis">
        <div class="card kpi"><div class="small muted">Séances faites</div><div class="v">{w.done} / {w.planned}</div></div>
        <div class="card kpi"><div class="small muted">Note diététique moyenne</div><div class="v" style="color: var(--green)">{w.avgScore == null ? '–' : `${fmtNum(w.avgScore)} / 10`}</div></div>
        <div class="card kpi"><div class="small muted">Gourmandises</div><div class="v" style="color: #9A3412">{w.treats}{max ? ` / ${max} max` : ''}</div></div>
        <div class="card kpi"><div class="small muted">Poids</div><div class="v">{lastW ? `${fmtNum(lastW.kg)} kg` : '–'}</div></div>
      </div>

      <div class="table-box">
        <table class="week">
          <thead><tr><th style="width: 100px"></th>{w.keys.map((k) => <th key={k} class={k === today.key ? 'today' : ''}><a href={'#/day/' + k} style="color: inherit; text-decoration: none">{DAYS[isoDay(k) - 1].abbr} {fromKey(k).getDate()}</a></th>)}</tr></thead>
          <tbody>
            <tr><th>Sport</th>{w.keys.map((k) => <td key={k}>{sessionCell(k)}</td>)}</tr>
            {MEALS.map((m) => <tr key={m.id}><th>{m.short}</th>{w.keys.map((k) => <td key={k}>{mealCell(k, m)}</td>)}</tr>)}
            <tr><th>Gourmandises</th>{w.keys.map((k) => <td key={k}>{treatCell(k)}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <div class="tiny muted">Chaque repas : note sur 10 et quantité (N normal, + un peu plus, − très peu, 0 pas du tout). Touche une case pour la modifier.</div>
    </div>
  );
}
