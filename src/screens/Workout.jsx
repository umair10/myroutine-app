import { useState } from 'preact/hooks';
import { store } from '../store.js';
import {
  catalog, exerciseUsage, lastExerciseEntry, lastWorkoutOfRoutine, workoutVolume,
  sessionsOn, fmtLong, KINDS, uid, deepClone, fmtNum
} from '../logic.js';
import { useStore, Back, go, toast, Icon } from '../ui.jsx';

export function defaultEntry(ex) {
  if (ex.kind === 'cardio') return { exId: ex.id, min: 30, km: null };
  if (ex.kind === 'hold') return { exId: ex.id, sets: [{ sec: 45 }, { sec: 45 }, { sec: 45 }] };
  return { exId: ex.id, sets: [{ reps: 10, kg: null }, { reps: 10, kg: null }, { reps: 10, kg: null }] };
}

const num = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

function NumInput({ value, onInput, label, width = 64, decimal }) {
  return (
    <input class="input compact center" style={`width: ${width}px; padding: 0 4px`} type="text" inputMode={decimal ? 'decimal' : 'numeric'}
      aria-label={label} value={value ?? ''} onInput={(e) => onInput(num(e.currentTarget.value))} />
  );
}

export function ExerciseCard({ entry, ex, onChange, onRemove }) {
  const setSet = (i, patch) => onChange({ ...entry, sets: entry.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const addSet = () => onChange({ ...entry, sets: [...entry.sets, { ...(entry.sets[entry.sets.length - 1] || {}) }] });
  const delSet = (i) => onChange({ ...entry, sets: entry.sets.filter((_, j) => j !== i) });
  return (
    <div class="card stack-s">
      <div class="between">
        <strong>{ex?.name || entry.exId}</strong>
        <button type="button" class="icon-btn plain" aria-label={`Retirer ${ex?.name || 'cet exercice'}`} onClick={onRemove}><Icon name="trash" size={18} /></button>
      </div>
      {ex?.kind === 'cardio' ? (
        <div class="row small">
          <NumInput label="Minutes" value={entry.min} onInput={(v) => onChange({ ...entry, min: v })} /> min
          <NumInput label="Kilomètres" decimal value={entry.km} onInput={(v) => onChange({ ...entry, km: v })} /> km <span class="tiny muted">(facultatif)</span>
        </div>
      ) : (
        <>
          {entry.sets.map((s, i) => (
            <div class="row small" key={i}>
              <span class="muted" style="width: 52px">Série {i + 1}</span>
              {ex?.kind === 'hold' ? (
                <><NumInput label={`Secondes série ${i + 1}`} value={s.sec} onInput={(v) => setSet(i, { sec: v })} /> s</>
              ) : (
                <>
                  <NumInput label={`Répétitions série ${i + 1}`} value={s.reps} onInput={(v) => setSet(i, { reps: v })} /> rép.
                  {ex?.weighted && <><NumInput label={`Charge série ${i + 1}`} decimal value={s.kg} onInput={(v) => setSet(i, { kg: v })} /> kg</>}
                </>
              )}
              <button type="button" class="icon-btn plain" style="margin-left: auto" aria-label={`Supprimer la série ${i + 1}`} onClick={() => delSet(i)}>×</button>
            </div>
          ))}
          <button type="button" class="btn small" style="align-self: flex-start" onClick={addSet}>+ Série</button>
        </>
      )}
    </div>
  );
}

export function Workout({ dateKey, wid }) {
  const data = useStore();
  const cat = catalog(data.exercises);
  const byId = Object.fromEntries(cat.map((e) => [e.id, e]));
  const routines = Object.values(data.routines);
  const planned = sessionsOn(routines, dateKey).find((s) => s.id === wid);
  const isNew = wid === 'new';
  const saved = !isNew ? data.days[dateKey]?.workouts?.[wid] : null;
  const routineId = planned?.routine.id || saved?.routineId || null;
  const [name, setName] = useState(saved?.name || planned?.routine.name || 'Séance libre');
  const [entries, setEntries] = useState(() => deepClone(saved?.exercises || []));
  const [adding, setAdding] = useState(!saved?.exercises?.length);
  const routine = routineId ? data.routines[routineId] : null;
  const programs = Object.values(data.programs || {}).sort((a, b) => a.name.localeCompare(b.name));
  const program = routine?.programId ? data.programs?.[routine.programId] : null;
  // Le programme pré-remplit les exercices avec les séries prévues ; il suffit de corriger ce qui a changé.
  const fromProgram = (pg) => deepClone(pg.exercises || []);
  const previous = routineId ? lastWorkoutOfRoutine(data.days, routineId, dateKey) : null;
  const usage = exerciseUsage(data.days);
  const sorted = [...cat].sort((a, b) => (usage[b.id] || 0) - (usage[a.id] || 0));
  const used = new Set(entries.map((e) => e.exId));
  const back = `day/${dateKey}`;

  const addExercise = (ex) => {
    const last = lastExerciseEntry(data.days, ex.id, dateKey);
    const entry = last ? { ...deepClone(last), exId: ex.id } : defaultEntry(ex);
    setEntries([...entries, entry]);
  };

  const createExercise = (ex) => setEntries([...entries, defaultEntry(ex)]);

  const save = () => {
    const clean = entries.map((e) => (e.sets ? { ...e, sets: e.sets.filter((s) => (s.reps ?? s.sec) != null) } : e))
      .filter((e) => (e.sets ? e.sets.length : e.min != null));
    if (!clean.length) return toast('Ajoute au moins un exercice');
    const id = isNew ? 'libre-' + uid() : wid;
    store.saveWorkout(dateKey, id, { routineId, name: name.trim() || 'Séance', exercises: clean, at: new Date().toISOString() }, planned ? wid : null);
    toast('Séance enregistrée');
    go(back);
  };

  const remove = () => {
    if (!confirm('Effacer le détail de cette séance ?')) return;
    store.deleteWorkout(dateKey, wid);
    go(back);
  };

  const vol = workoutVolume({ exercises: entries });

  return (
    <div class="stack">
      <div class="row">
        <Back to={back} />
        <div class="grow"><div class="small muted">{fmtLong(dateKey)}{planned ? ` · ${planned.slot.start}` : ''}</div>
          {planned ? <h1 style="font-size: 24px">{name}</h1>
            : <input class="input" style="font-family: 'Space Grotesk', sans-serif; font-size: 20px; font-weight: 700" aria-label="Nom de la séance" value={name} onInput={(e) => setName(e.currentTarget.value)} />}
        </div>
      </div>

      {!entries.length && program && (
        <button type="button" class="btn primary block" onClick={() => { setEntries(fromProgram(program)); setAdding(false); }}>
          Démarrer le programme « {program.name} »
        </button>
      )}

      {!entries.length && !program && programs.length > 0 && (
        <div class="stack-s">
          <div class="label">Démarrer un programme</div>
          <div class="row" style="flex-wrap: wrap; gap: 6px">
            {programs.map((pg) => <button type="button" key={pg.id} class="btn small" style="border-radius: 999px" onClick={() => { setEntries(fromProgram(pg)); setAdding(false); if (isNew) setName(pg.name); }}>{pg.name}</button>)}
          </div>
        </div>
      )}

      {!entries.length && previous && (
        <button type="button" class="btn dark block" onClick={() => { setEntries(deepClone(previous.exercises)); setAdding(false); }}>
          Reprendre ma dernière séance ({previous.exercises.length} exercice{previous.exercises.length > 1 ? 's' : ''})
        </button>
      )}

      {entries.map((e, i) => (
        <ExerciseCard key={e.exId + i} entry={e} ex={byId[e.exId]}
          onChange={(v) => setEntries(entries.map((x, j) => (j === i ? v : x)))}
          onRemove={() => setEntries(entries.filter((_, j) => j !== i))} />
      ))}

      {entries.length > 0 && (
        <div class="tiny muted">{vol.exercises} exercice{vol.exercises > 1 ? 's' : ''} · {vol.sets} série{vol.sets > 1 ? 's' : ''}{vol.reps ? ` · ${vol.reps} répétitions` : ''}{vol.cardioMin ? ` · ${fmtNum(vol.cardioMin, 0)} min de cardio` : ''}</div>
      )}

      {adding ? (
        <ExercisePicker cat={sorted} used={used} onPick={addExercise} onCreate={createExercise} onClose={entries.length > 0 ? () => setAdding(false) : null} />
      ) : (
        <button type="button" class="btn block" style="border-style: dashed; color: var(--green)" onClick={() => setAdding(true)}>+ Ajouter un exercice</button>
      )}

      <div class="sheet-foot stack-s">
        <button type="button" class="btn primary big block" onClick={save}>Enregistrer la séance</button>
        {saved && <button type="button" class="btn danger block" onClick={remove}>Effacer le détail</button>}
      </div>
    </div>
  );
}

/** Liste de choix des exercices (favoris en premier) + création d'un exercice perso */
export function ExercisePicker({ cat, used, onPick, onCreate, onClose }) {
  const [newEx, setNewEx] = useState(null);
  const create = () => {
    const nm = newEx.name.trim();
    if (!nm) return;
    const id = 'perso-' + uid();
    const ex = { name: nm, kind: newEx.kind, weighted: newEx.kind === 'reps' };
    store.saveExercise(id, ex);
    onCreate({ id, ...ex });
    setNewEx(null);
  };
  return (
    <div class="card dashed stack-s">
      <div class="between"><strong>Ajouter un exercice</strong>{onClose && <button type="button" class="btn small" onClick={onClose}>Fermer</button>}</div>
      <div class="row" style="flex-wrap: wrap; gap: 6px">
        {cat.filter((ex) => !used.has(ex.id)).map((ex) => (
          <button type="button" key={ex.id} class="btn small" style="border-radius: 999px" onClick={() => onPick(ex)}>+ {ex.name}</button>
        ))}
      </div>
      {!newEx ? (
        <button type="button" class="btn small" style="align-self: flex-start; color: var(--green)" onClick={() => setNewEx({ name: '', kind: 'reps' })}>Nouvel exercice…</button>
      ) : (
        <div class="stack-s">
          <input class="input compact" placeholder="Nom de l'exercice" aria-label="Nom du nouvel exercice" value={newEx.name} onInput={(e) => setNewEx({ ...newEx, name: e.currentTarget.value })} />
          <select class="input compact" aria-label="Type d'exercice" value={newEx.kind} onChange={(e) => setNewEx({ ...newEx, kind: e.currentTarget.value })}>
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
          <div class="row"><button type="button" class="btn small grow" onClick={() => setNewEx(null)}>Annuler</button><button type="button" class="btn small primary grow" onClick={create}>Ajouter au catalogue</button></div>
        </div>
      )}
    </div>
  );
}
