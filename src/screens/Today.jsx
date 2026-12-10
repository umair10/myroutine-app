import { store } from '../store.js';
import { dayVerdict, workoutVolume, MEALS, QTYS, sessionsOn, nextSession, dayStats, weekStats, weightList, fmtLong, fmtShort, fmtNum, addDays, isoDay, DAYS } from '../logic.js';
import { useStore, useToday, scoreClass, Icon, toast } from '../ui.jsx';

export function Today({ dateKey }) {
  const data = useStore();
  const today = useToday();
  const key = dateKey || today.key;
  const isToday = key === today.key;
  const routines = Object.values(data.routines);
  const day = data.days[key] || {};
  const sessions = sessionsOn(routines, key);
  const freeWorkouts = Object.entries(day.workouts || {}).filter(([wid, w]) => w && wid.startsWith('libre-'));
  const stats = dayStats(day, routines, key);
  const verdict = dayVerdict(stats);
  const dayTreats = stats.sugar + stats.fried;
  const goals = sessions.length + MEALS.length + freeWorkouts.length;
  const reached = stats.done + stats.mealsDone + freeWorkouts.length;
  const pct = goals ? Math.round((reached / goals) * 100) : 0;
  const next = isToday ? nextSession(routines, key, today.time) : null;
  const week = weekStats(data.days, routines, key);
  const max = data.profile.treatsMaxWeek;
  const weights = weightList(data.weights);
  const last = weights[weights.length - 1];
  const weekAgo = weights.filter((w) => w.key <= addDays(last?.key || key, -7)).pop();

  return (
    <div class="stack">
      <div class="between" style="align-items: flex-start">
        <div>
          <div class="row small muted">
            <a href={'#/day/' + addDays(key, -1)} class="icon-btn plain" aria-label="Jour précédent" style="width: 32px; height: 32px"><Icon name="left" size={18} /></a>
            <span>{fmtLong(key)}</span>
            <a href={'#/day/' + addDays(key, 1)} class="icon-btn plain" aria-label="Jour suivant" style="width: 32px; height: 32px"><Icon name="right" size={18} /></a>
          </div>
          <h1>{isToday ? "Aujourd'hui" : 'Journée'}</h1>
          {!isToday && <a href="#/today" class="small">Revenir à aujourd'hui</a>}
        </div>
        <div class="ring" style={`background: conic-gradient(var(--green) 0 ${pct}%, #DDE2DA ${pct}% 100%)`} role="img" aria-label={`${reached} objectifs sur ${goals}`}>
          <div><strong>{reached}/{goals}</strong><span class="tiny muted">objectifs</span></div>
        </div>
      </div>

      <section class={'day-score ' + verdict.cls} aria-label="Note du jour">
        <div>
          <div class="small" style="font-weight: 600">Note du jour</div>
          <div class="day-score-num">{stats.avgScore == null ? '–' : fmtNum(stats.avgScore)}<span>/10</span></div>
        </div>
        <div style="text-align: right">
          <div class="day-verdict">{verdict.label}</div>
          <div class="small" style="margin-top: 4px">{dayTreats === 0 ? 'Aucune gourmandise' : `${stats.sugar ? `${stats.sugar} sucrée${stats.sugar > 1 ? 's' : ''}` : ''}${stats.sugar && stats.fried ? ' · ' : ''}${stats.fried ? `${stats.fried} friture${stats.fried > 1 ? 's' : ''}` : ''}`}</div>
          <div class="tiny" style="margin-top: 2px; opacity: 0.85">{stats.mealsDone}/3 repas saisis</div>
        </div>
      </section>

      <section class="stack-s">
        <h2>Sport</h2>
        {sessions.length === 0 && freeWorkouts.length === 0 && <div class="card muted small">Aucune séance prévue ce jour. <a href="#/routines">Gérer les routines</a></div>}
        {sessions.map((s) => {
          const done = !!day.sessions?.[s.id];
          const w = day.workouts?.[s.id];
          return (
            <div class="card row" key={s.id}>
              <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--green-soft); display: flex; align-items: center; justify-content: center; flex: 0 0 auto">
                <Icon name="dumbbell" color="#0B6B50" />
              </div>
              <div class="grow">
                <div style="font-weight: 600">{s.routine.name}</div>
                <div class="small muted">{s.slot.start}{s.slot.end ? ` – ${s.slot.end}` : ''}</div>
              </div>
              <div class="stack-s" style="align-items: flex-end; gap: 4px">
                <button type="button" class={'btn small ' + (done ? 'primary' : '')} aria-pressed={done}
                  onClick={() => { store.setSessionDone(key, s.id, !done); if (!done) toast('Séance enregistrée'); }}>
                  {done ? <><Icon name="check" size={16} /> Fait</> : 'Marquer fait'}
                </button>
                <a href={`#/workout/${key}/${s.id}`} class="tiny" style="font-weight: 600; padding: 4px 0">{w ? `${w.exercises.length} exercice${w.exercises.length > 1 ? 's' : ''}` : '+ Exercices'}</a>
              </div>
            </div>
          );
        })}
        {freeWorkouts.map(([wid, w]) => (
          <a href={`#/workout/${key}/${wid}`} class="card row" key={wid}>
            <div style="width: 44px; height: 44px; border-radius: 12px; background: var(--green-soft); display: flex; align-items: center; justify-content: center; flex: 0 0 auto">
              <Icon name="dumbbell" color="#0B6B50" />
            </div>
            <div class="grow"><div style="font-weight: 600">{w.name}</div><div class="small muted">{w.exercises.length} exercice{w.exercises.length > 1 ? 's' : ''} · {workoutVolume(w).sets} séries</div></div>
            <span class="pill green">Fait</span>
          </a>
        ))}
        <a href={`#/workout/${key}/new`} class="btn small" style="align-self: flex-start; border-style: dashed; color: var(--green)">+ Séance libre</a>
        {next && <div class="tiny muted" style="padding-left: 4px">Prochaine : {next.key === key ? "aujourd'hui" : `${DAYS[isoDay(next.key) - 1].label.toLowerCase()} ${fmtShort(next.key)}`} à {next.slot.start}, {next.routine.name}</div>}
      </section>

      <section class="stack-s">
        <h2>Repas</h2>
        {MEALS.map((m) => {
          const meal = day.meals?.[m.id];
          const href = `#/meal/${key}/${m.id}`;
          if (!meal?.qty) {
            return (
              <a href={href} class="card dashed between" key={m.id}>
                <div><div style="font-weight: 600">{m.label}</div><div class="small muted">Pas encore saisi</div></div>
                <span style="color: var(--green); font-weight: 600" class="small">Saisir</span>
              </a>
            );
          }
          const parts = [QTYS.find((q) => q.id === meal.qty)?.label];
          const treats = [];
          if (meal.sugar) treats.push(`${meal.sugar} sucré${meal.sugar > 1 ? 's' : ''}`);
          if (meal.fried) treats.push(`${meal.fried} friture${meal.fried > 1 ? 's' : ''}`);
          return (
            <a href={href} class="card between" key={m.id}>
              <div class="grow">
                <div style="font-weight: 600">{m.label}</div>
                <div class="small muted">{parts.join(' · ')} · {treats.length ? <span style="color: #9A3412; font-weight: 600">{treats.join(', ')}</span> : 'aucune gourmandise'}</div>
              </div>
              <span class={'score ' + scoreClass(meal.score)}>{meal.score}</span>
            </a>
          );
        })}
      </section>

      <section class="card cream stack-s">
        <div class="between"><strong>Gourmandises cette semaine</strong><span style="color: var(--orange-ink); font-weight: 700">{week.treats}{max ? ` / ${max} max` : ''}</span></div>
        {max ? <div class="bar"><div style={`width: ${Math.min(100, (week.treats / max) * 100)}%`} /></div> : null}
        <div class="tiny muted">{week.sugar} sucrée{week.sugar > 1 ? 's' : ''} · {week.fried} friture{week.fried > 1 ? 's' : ''}{!max && <> · <a href="#/profile">fixer un maximum</a></>}</div>
      </section>

      <a href="#/weight" class="card between">
        <div>
          <div class="small muted">{last ? `Poids (${last.key === today.key ? "aujourd'hui" : fmtShort(last.key)})` : 'Poids'}</div>
          {last ? <strong style="font-size: 18px">{fmtNum(last.kg)} kg</strong> : <span class="muted">Aucune pesée</span>}
          {last && weekAgo && <span class="tiny" style="color: var(--green); margin-left: 6px">{last.kg - weekAgo.kg <= 0 ? '−' : '+'}{fmtNum(Math.abs(last.kg - weekAgo.kg))} kg sur 7 j</span>}
        </div>
        <span style="color: var(--green); font-weight: 600" class="small">Peser</span>
      </a>
    </div>
  );
}
