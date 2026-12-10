import { dayStats, dayVerdict, catalog, MEALS, QTYS, weekStats, sessionsOn, DAYS, isoDay, fromKey, addDays, mondayOf, fmtNum, weightList } from '../logic.js';
import { useStore, useToday, scoreClass, Icon } from '../ui.jsx';
import { BilanTabs } from './Progress.jsx';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function csvEscape(v) {
  const s = v == null ? '' : String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportCsv(data) {
  const routines = Object.values(data.routines);
  const cat = catalog(data.exercises);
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
    for (const [wid, w] of Object.entries(day.workouts || {})) {
      for (const e of w?.exercises || []) {
        const ex = cat.find((x) => x.id === e.exId);
        const detail = e.sets ? e.sets.map((st) => st.sec != null ? `${st.sec}s` : `${st.reps}${st.kg ? '×' + st.kg + 'kg' : ''}`).join(' / ') : `${e.min} min${e.km ? ' ' + e.km + ' km' : ''}`;
        lines.push([key, 'exercice', `${w.name} : ${ex?.name || e.exId}`, '', '', '', '', '', '', detail].map(csvEscape).join(';'));
      }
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
    const free = Object.entries(data.days[key]?.workouts || {}).filter(([wid, w]) => w && wid.startsWith('libre-'));
    if (!list.length && !free.length) return <span class="cell none">—</span>;
    return [...free.map(([wid, w]) => <div key={wid} style="margin-bottom: 3px"><a href={`#/workout/${key}/${wid}`} class="cell good" style="text-decoration: none">{w.name.split(' ')[0]} · fait</a></div>), ...list.map((s) => {
      const done = data.days[key]?.sessions?.[s.id];
      const past = key < today.key;
      const cls = done ? 'good' : past ? 'bad' : 'plan';
      return <div key={s.id} style="margin-bottom: 3px"><a href={`#/workout/${key}/${s.id}`} class={'cell ' + cls} style="text-decoration: none">{s.routine.name.split(' ')[0]} {done ? '· fait' : past ? '· raté' : s.slot.start}</a></div>;
    })];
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
        <div><div class="small muted">{title}</div><h1>Bilan de la semaine</h1><div style="margin-top: 8px"><BilanTabs current="week" /></div></div>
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
            <tr><th>Note du jour</th>{w.keys.map((k) => { const st = dayStats(data.days[k], routines, k); const v = dayVerdict(st); return <td key={k}>{st.avgScore == null ? <span class="cell none">—</span> : <a href={'#/day/' + k} class={'cell ' + (v.cls === 'good' ? 'good' : v.cls === 'mid' ? 'mid' : 'bad')} style="text-decoration: none; font-size: 14px">{fmtNum(st.avgScore)}</a>}</td>; })}</tr>
            <tr><th>Sport</th>{w.keys.map((k) => <td key={k}>{sessionCell(k)}</td>)}</tr>
            {MEALS.map((m) => <tr key={m.id}><th>{m.short}</th>{w.keys.map((k) => <td key={k}>{mealCell(k, m)}</td>)}</tr>)}
            <tr><th>Gourmandises</th>{w.keys.map((k) => <td key={k}>{treatCell(k)}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <div class="tiny muted">Note du jour en vert : journée réussie (moyenne ≥ 7 et aucune gourmandise), orange : correcte (≥ 5 et 1 gourmandise au plus), rouge : à améliorer. Chaque repas : note sur 10 et quantité (N normal, + un peu plus, − très peu, 0 pas du tout). Touche une case pour la modifier.</div>
    </div>
  );
}
