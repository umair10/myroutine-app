import { useState } from 'preact/hooks';
import { store } from '../store.js';
import { catalog, exerciseUsage, lastExerciseEntry, workoutVolume, uid, deepClone } from '../logic.js';
import { useStore, useToday, Back, go, toast } from '../ui.jsx';
import { ExerciseCard, ExercisePicker, defaultEntry } from './Workout.jsx';

export function programSummary(pg, byId) {
  const v = workoutVolume(pg);
  const names = (pg.exercises || []).map((e) => byId[e.exId]?.name || e.exId);
  return `${v.exercises} exercice${v.exercises > 1 ? 's' : ''} · ${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}`;
}

export function ProgramEdit({ id }) {
  const data = useStore();
  const today = useToday();
  const existing = id !== 'new' ? data.programs?.[id] : null;
  const [name, setName] = useState(existing?.name || '');
  const [entries, setEntries] = useState(() => deepClone(existing?.exercises || []));
  const [adding, setAdding] = useState(!existing);
  const [error, setError] = useState(null);
  const cat = catalog(data.exercises);
  const byId = Object.fromEntries(cat.map((e) => [e.id, e]));
  const usage = exerciseUsage(data.days);
  const sorted = [...cat].sort((a, b) => (usage[b.id] || 0) - (usage[a.id] || 0));
  const used = new Set(entries.map((e) => e.exId));
  const linked = Object.values(data.routines).filter((r) => r.programId === id);

  if (id !== 'new' && !existing && store.ready) return <div class="stack"><Back to="routines" /><p>Programme introuvable.</p></div>;

  const addExercise = (ex) => {
    const last = lastExerciseEntry(data.days, ex.id, today.key + 'z');
    setEntries([...entries, last ? { ...deepClone(last), exId: ex.id } : defaultEntry(ex)]);
  };

  const save = () => {
    if (!name.trim()) return setError('Donne un nom au programme.');
    if (!entries.length) return setError('Ajoute au moins un exercice.');
    store.saveProgram({ id: existing?.id || 'prog-' + uid(), name: name.trim(), exercises: entries });
    toast('Programme enregistré');
    go('routines');
  };

  const remove = () => {
    if (!confirm(`Supprimer le programme « ${existing.name} » ? Les séances déjà faites restent dans l'historique.`)) return;
    for (const r of linked) store.saveRoutine({ ...r, programId: null });
    store.deleteProgram(existing.id);
    go('routines');
  };

  return (
    <div class="stack">
      <div class="row"><Back to="routines" /><h1 style="font-size: 24px">{existing ? 'Modifier le programme' : 'Nouveau programme'}</h1></div>
      <div class="field">
        <label class="label" for="pgname">Nom du programme</label>
        <input id="pgname" class="input" placeholder="Ex. Haut du corps A" value={name} onInput={(e) => setName(e.currentTarget.value)} />
      </div>
      <div class="small muted">Les séries prévues ici pré-rempliront tes séances. Le jour J, tu n'as qu'à corriger ce qui a changé.</div>

      {entries.map((e, i) => (
        <ExerciseCard key={e.exId + i} entry={e} ex={byId[e.exId]}
          onChange={(v) => setEntries(entries.map((x, j) => (j === i ? v : x)))}
          onRemove={() => setEntries(entries.filter((_, j) => j !== i))} />
      ))}

      {adding ? (
        <ExercisePicker cat={sorted} used={used} onPick={addExercise} onCreate={(ex) => setEntries([...entries, defaultEntry(ex)])} onClose={entries.length ? () => setAdding(false) : null} />
      ) : (
        <button type="button" class="btn block" style="border-style: dashed; color: var(--green)" onClick={() => setAdding(true)}>+ Ajouter un exercice</button>
      )}

      {linked.length > 0 && <div class="tiny muted">Utilisé par : {linked.map((r) => r.name).join(', ')}</div>}
      {error && <div class="error" role="alert">{error}</div>}

      <div class="sheet-foot stack-s">
        <button type="button" class="btn primary big block" onClick={save}>Enregistrer le programme</button>
        {existing && <button type="button" class="btn danger block" onClick={remove}>Supprimer le programme</button>}
      </div>
    </div>
  );
}
