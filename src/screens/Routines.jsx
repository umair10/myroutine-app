import { useState } from 'preact/hooks';
import { store } from '../store.js';
import { DAYS, routineStatus, fmtShort, uid, catalog } from '../logic.js';
import { programSummary } from './Programs.jsx';
import { useStore, useToday, Back, go, toast } from '../ui.jsx';

function summary(r) {
  return [...(r.slots || [])]
    .sort((a, b) => a.day - b.day)
    .map((s) => `${DAYS[s.day - 1].abbr} ${s.start}${s.end ? '–' + s.end : ''}`)
    .join(' · ');
}

export function Routines() {
  const data = useStore();
  const today = useToday();
  const programs = Object.values(data.programs || {}).sort((a, b) => a.name.localeCompare(b.name));
  const byId = Object.fromEntries(catalog(data.exercises).map((e) => [e.id, e]));
  const all = Object.values(data.routines).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const groups = [
    ['active', 'En cours'],
    ['upcoming', 'À venir'],
    ['done', 'Terminées']
  ];
  return (
    <div class="stack">
      <div class="between">
        <h1>Sport</h1>
        <a href="#/routine/new" class="btn primary">+ Routine</a>
      </div>
      {all.length === 0 && (
        <div class="card stack-s">
          <strong>Aucune routine pour l'instant</strong>
          <span class="small muted">Exemple : musculation haut du corps le mardi à 17 h et le jeudi à 21 h, sans date de fin.</span>
        </div>
      )}
      <section class="stack-s">
        <div class="between"><h2>Programmes d'exercices</h2><a href="#/program/new" class="btn small">+ Programme</a></div>
        {programs.length === 0 && <div class="card small muted">Un programme est une liste d'exercices avec leurs séries prévues, par ex. « Haut du corps A ». Rattache-le à une routine : tes séances seront pré-remplies.</div>}
        {programs.map((pg) => (
          <a href={'#/program/' + pg.id} class="card between" key={pg.id}>
            <div class="grow"><div style="font-weight: 600">{pg.name}</div><div class="tiny muted">{programSummary(pg, byId)}</div></div>
          </a>
        ))}
      </section>
      <h2>Routines</h2>
      {groups.map(([st, title]) => {
        const list = all.filter((r) => routineStatus(r, today.key) === st);
        if (!list.length) return null;
        return (
          <section class="stack-s" key={st}>
            <h2 class="small muted" style="font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em">{title}</h2>
            {list.map((r) => (
              <a href={'#/routine/' + r.id} class="card between" key={r.id} style={st === 'done' ? 'opacity: 0.7' : ''}>
                <div class="grow"><div style="font-weight: 600">{r.name}</div><div class="tiny muted">{summary(r)}{r.programId && data.programs?.[r.programId] ? ` · programme ${data.programs[r.programId].name}` : ''}</div></div>
                {r.endDate && st !== 'done' && <span class="pill orange">jusqu'au {fmtShort(r.endDate)}</span>}
                {st === 'upcoming' && !r.endDate && <span class="pill blue">dès le {fmtShort(r.startDate)}</span>}
                {st === 'upcoming' && r.endDate && <span class="pill blue">dès le {fmtShort(r.startDate)}</span>}
                {st === 'active' && !r.endDate && <span class="pill grey">sans fin</span>}
              </a>
            ))}
          </section>
        );
      })}
    </div>
  );
}

export function RoutineEdit({ id }) {
  const data = useStore();
  const today = useToday();
  const existing = id !== 'new' ? data.routines[id] : null;
  const [name, setName] = useState(existing?.name || '');
  const [slots, setSlots] = useState(existing?.slots || []);
  const [startDate, setStartDate] = useState(existing?.startDate || today.key);
  const [endDate, setEndDate] = useState(existing?.endDate || '');
  const [noEnd, setNoEnd] = useState(existing ? !existing.endDate : true);
  const [programId, setProgramId] = useState(existing?.programId || '');
  const programs = Object.values(data.programs || {}).sort((a, b) => a.name.localeCompare(b.name));
  const [error, setError] = useState(null);

  if (id !== 'new' && !existing && store.ready) {
    return <div class="stack"><Back to="routines" /><p>Routine introuvable.</p></div>;
  }

  const toggleDay = (n) => {
    if (slots.some((s) => s.day === n)) setSlots(slots.filter((s) => s.day !== n));
    else {
      const ref = slots[slots.length - 1];
      setSlots([...slots, { day: n, start: ref?.start || '18:00', end: ref?.end || '19:00' }].sort((a, b) => a.day - b.day));
    }
  };
  const setSlot = (day, field, value) => setSlots(slots.map((s) => (s.day === day ? { ...s, [field]: value } : s)));

  const save = () => {
    if (!name.trim()) return setError('Donne un nom à la routine.');
    if (!slots.length) return setError('Choisis au moins un jour.');
    if (slots.some((s) => !s.start)) return setError('Indique une heure de début pour chaque jour.');
    if (slots.some((s) => s.end && s.end <= s.start)) return setError("L'heure de fin doit être après l'heure de début.");
    if (!noEnd && !endDate) return setError('Indique la date de fin, ou coche « Sans date de fin ».');
    if (!noEnd && endDate < startDate) return setError('La date de fin doit être après la date de début.');
    store.saveRoutine({ id: existing?.id || uid(), name: name.trim(), slots, startDate, endDate: noEnd ? null : endDate, programId: programId || null });
    toast('Routine enregistrée');
    go('routines');
  };

  const remove = () => {
    if (!confirm(`Supprimer la routine « ${existing.name} » ? Les séances déjà cochées restent dans l'historique.`)) return;
    store.deleteRoutine(existing.id);
    go('routines');
  };

  return (
    <div class="stack">
      <div class="row"><Back to="routines" /><h1 style="font-size: 24px">{existing ? 'Modifier la routine' : 'Nouvelle routine'}</h1></div>

      <div class="field">
        <label class="label" for="rname">Nom</label>
        <input id="rname" class="input" type="text" placeholder="Ex. Musculation haut du corps" value={name} onInput={(e) => setName(e.currentTarget.value)} />
      </div>

      <div class="stack-s">
        <div class="label" id="days-label">Jours</div>
        <div class="days" role="group" aria-labelledby="days-label">
          {DAYS.map((d) => {
            const on = slots.some((s) => s.day === d.n);
            return <button type="button" key={d.n} class={'day-btn ' + (on ? 'on' : '')} aria-pressed={on} aria-label={d.label} onClick={() => toggleDay(d.n)}>{d.short}</button>;
          })}
        </div>
      </div>

      {slots.length > 0 && (
        <div class="stack-s">
          <div class="label">Horaires (un par jour)</div>
          {slots.map((s) => (
            <div class="row" key={s.day}>
              <span style="width: 78px; font-weight: 600">{DAYS[s.day - 1].label}</span>
              <input class="input compact grow" type="time" aria-label={`Début ${DAYS[s.day - 1].label}`} value={s.start} onInput={(e) => setSlot(s.day, 'start', e.currentTarget.value)} />
              <span class="muted">→</span>
              <input class="input compact grow" type="time" aria-label={`Fin ${DAYS[s.day - 1].label}`} value={s.end} onInput={(e) => setSlot(s.day, 'end', e.currentTarget.value)} />
            </div>
          ))}
        </div>
      )}

      <div class="stack-s">
        <div class="label">Période</div>
        <div class="row">
          <div class="field grow"><label class="tiny muted" for="rstart">Du</label><input id="rstart" class="input compact" type="date" value={startDate} onInput={(e) => setStartDate(e.currentTarget.value)} /></div>
          <div class="field grow"><label class="tiny muted" for="rend">Au</label><input id="rend" class="input compact" type="date" disabled={noEnd} value={noEnd ? '' : endDate} onInput={(e) => setEndDate(e.currentTarget.value)} /></div>
        </div>
        <label class="row" style="min-height: 40px"><input type="checkbox" class="switch" checked={noEnd} onChange={(e) => setNoEnd(e.currentTarget.checked)} />Sans date de fin</label>
      </div>

      <div class="field">
        <label class="label" for="rprog">Programme d'exercices (facultatif)</label>
        <select id="rprog" class="input" value={programId} onChange={(e) => setProgramId(e.currentTarget.value)}>
          <option value="">Aucun</option>
          {programs.map((pg) => <option key={pg.id} value={pg.id}>{pg.name}</option>)}
        </select>
        <div class="tiny muted">{programs.length ? 'Tes séances de cette routine seront pré-remplies avec ce programme.' : <>Aucun programme pour l'instant : <a href="#/program/new">en créer un</a>.</>}</div>
      </div>

      {error && <div class="error" role="alert">{error}</div>}

      <div class="sheet-foot stack-s">
        <button type="button" class="btn primary big block" onClick={save}>Enregistrer</button>
        {existing && <button type="button" class="btn danger block" onClick={remove}>Supprimer la routine</button>}
      </div>
    </div>
  );
}
