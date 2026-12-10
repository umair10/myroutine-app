import { useState } from 'preact/hooks';
import { store } from '../store.js';
import { weightList, fmtNum, fmtShort, addDays, bmi, parseWeightCsv, parseNumber } from '../logic.js';
import { useStore, useToday, Icon, toast } from '../ui.jsx';
import { WeightChart, WeightFullscreen, RangePills, RANGES } from './WeightChart.jsx';

export function Weight() {
  const data = useStore();
  const today = useToday();
  const [range, setRange] = useState('3m');
  const [adding, setAdding] = useState(false);
  const [kgText, setKgText] = useState('');
  const [dateKey, setDateKey] = useState(today.key);
  const [preview, setPreview] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [full, setFull] = useState(false);
  const p = data.profile;
  const list = weightList(data.weights);
  const last = list[list.length - 1];
  const days = RANGES.find((r) => r[0] === range)[2];
  const shown = days ? list.filter((w) => w.key >= addDays(today.key, -days)) : list;
  const first = shown[0];
  const imc = last && bmi(last.kg, p.heightCm);

  const addWeight = () => {
    const kg = parseNumber(kgText);
    if (!kg || kg < 20 || kg > 400) return toast('Poids invalide');
    store.saveWeight(dateKey, Math.round(kg * 10) / 10);
    setAdding(false); setKgText('');
    toast('Pesée enregistrée');
  };

  const onFile = async (e) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    const res = parseWeightCsv(await file.text());
    const fresh = res.rows.filter((r) => !data.weights[r.key]);
    setPreview({ name: file.name, ...res, fresh, dup: res.rows.length - fresh.length });
  };

  const doImport = async () => {
    const n = preview.fresh.length;
    await store.importWeights(preview.fresh);
    setPreview(null);
    toast(`${n} pesée${n > 1 ? 's' : ''} importée${n > 1 ? 's' : ''}`);
  };

  return (
    <div class="stack">
      <div class="between"><h1>Profil et poids</h1><a href="#/notifications" class="small" style="font-weight: 600; padding: 12px 0">Notifications</a></div>

      <a href="#/profile" class="card row">
        <div style="width: 44px; height: 44px; border-radius: 50%; background: var(--ink); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; flex: 0 0 auto">
          {(p.name || '?').split(/\s+/).map((s) => s[0]).join('').slice(0, 2).toUpperCase()}
        </div>
        <div class="grow small muted">
          <div style="font-weight: 600; color: var(--ink); font-size: 15px">{p.name || 'Mon profil'}</div>
          {[p.heightCm && `${fmtNum(p.heightCm / 100, 2)} m`, p.targetKg && `objectif ${fmtNum(p.targetKg)} kg`, imc && `IMC ${fmtNum(imc)}`].filter(Boolean).join(' · ') || 'Renseigne ta taille et ton objectif'}
        </div>
        <span class="btn small">Modifier</span>
      </a>

      <div class="card stack-s">
        <div class="between" style="align-items: flex-end">
          <div>
            <div class="small muted">{last ? `Dernière pesée · ${fmtShort(last.key)}` : 'Aucune pesée'}</div>
            {last && <div class="big-num">{fmtNum(last.kg)} <span style="font-size: 16px">kg</span></div>}
          </div>
          <div class="small" style="text-align: right">
            {first && last && first.key !== last.key && <div style={`font-weight: 600; color: ${last.kg <= first.kg ? 'var(--green)' : 'var(--orange-ink)'}`}>{last.kg <= first.kg ? '−' : '+'}{fmtNum(Math.abs(last.kg - first.kg))} kg sur la période</div>}
            {last && p.targetKg && <div class="muted">{last.kg > p.targetKg ? `encore ${fmtNum(last.kg - p.targetKg)} kg` : 'objectif atteint'}</div>}
          </div>
        </div>
        <RangePills range={range} setRange={setRange} />
        <WeightChart points={shown} target={p.targetKg} height={210} from={days ? addDays(today.key, -days) : null} to={today.key} />
        <div class="between tiny muted"><span>Touche la courbe pour lire une date.</span>
          {list.length > 1 && <button type="button" class="btn small" onClick={() => setFull(true)}>Plein écran</button>}
        </div>
        {full && <WeightFullscreen list={list} target={p.targetKg} today={today.key} range={range} setRange={setRange} onClose={() => setFull(false)} />}
      </div>

      {!adding ? (
        <button type="button" class="btn primary big block" onClick={() => { setAdding(true); setDateKey(today.key); }}>+ Ajouter une pesée</button>
      ) : (
        <div class="card accent stack-s">
          <div class="row">
            <div class="field grow"><label class="label" for="kg">Poids (kg)</label><input id="kg" class="input" type="text" inputMode="decimal" placeholder="82,4" value={kgText} onInput={(e) => setKgText(e.currentTarget.value)} autoFocus /></div>
            <div class="field grow"><label class="label" for="wdate">Date</label><input id="wdate" class="input" type="date" value={dateKey} max={today.key} onInput={(e) => setDateKey(e.currentTarget.value)} /></div>
          </div>
          {data.weights[dateKey] && <div class="tiny muted">Remplacera la pesée du {fmtShort(dateKey)} ({fmtNum(data.weights[dateKey].kg)} kg).</div>}
          <div class="row"><button type="button" class="btn grow" onClick={() => setAdding(false)}>Annuler</button><button type="button" class="btn primary grow" onClick={addWeight}>Enregistrer</button></div>
        </div>
      )}

      <div class="card dashed stack-s">
        <div class="row"><Icon name="upload" color="#0B6B50" /><strong>Importer un historique</strong></div>
        {!preview && <>
          <div class="small muted">Export Withings (fichier weight.csv) ou tout fichier CSV avec une colonne date et une colonne poids.</div>
          <label class="btn dark block" style="position: relative">Choisir un fichier
            <input type="file" accept=".csv,text/csv,text/plain" onChange={onFile} style="position: absolute; inset: 0; opacity: 0; cursor: pointer" />
          </label>
          <details class="tiny muted"><summary>Comment récupérer l'export Withings ?</summary>
            Sur un ordinateur, ouvre le tableau de bord en ligne Withings, menu des paramètres de ton compte, « Télécharger mes données ». Tu reçois une archive .zip par e-mail : décompresse-la et choisis le fichier weight.csv.
          </details>
        </>}
        {preview && (
          <>
            <div style="background: var(--bg); border-radius: 10px; padding: 10px 12px" class="small">
              <div><strong>{preview.name}</strong></div>
              {preview.error ? <div class="error">{preview.error}</div> : <>
                <div>{preview.rows.length} pesée{preview.rows.length > 1 ? 's' : ''} du {fmtShort(preview.rows[0].key)} {preview.rows[0].key.slice(0, 4)} au {fmtShort(preview.rows[preview.rows.length - 1].key)} {preview.rows[preview.rows.length - 1].key.slice(0, 4)}</div>
                {preview.dup > 0 && <div style="color: var(--orange-ink)">{preview.dup} date{preview.dup > 1 ? 's' : ''} déjà présente{preview.dup > 1 ? 's' : ''}, ignorée{preview.dup > 1 ? 's' : ''}</div>}
                {preview.skipped > 0 && <div class="muted">{preview.skipped} ligne{preview.skipped > 1 ? 's' : ''} sans poids, ignorée{preview.skipped > 1 ? 's' : ''}</div>}
              </>}
            </div>
            <div class="row">
              <button type="button" class="btn grow" onClick={() => setPreview(null)}>Annuler</button>
              {!preview.error && <button type="button" class="btn dark grow" disabled={!preview.fresh.length} onClick={doImport}>Importer {preview.fresh.length} pesée{preview.fresh.length > 1 ? 's' : ''}</button>}
            </div>
          </>
        )}
      </div>

      {list.length > 0 && (
        <div class="card">
          <h2 style="margin-bottom: 4px">Historique</h2>
          {[...list].reverse().slice(0, showAll ? undefined : 8).map((w) => (
            <div class="list-item" key={w.key}>
              <span class="grow">{fmtShort(w.key)} {w.key.slice(0, 4)}</span>
              <strong>{fmtNum(w.kg)} kg</strong>
              <button type="button" class="icon-btn plain" aria-label={`Supprimer la pesée du ${fmtShort(w.key)}`} onClick={() => { if (confirm('Supprimer cette pesée ?')) store.deleteWeight(w.key); }}><Icon name="trash" size={18} /></button>
            </div>
          ))}
          {list.length > 8 && <button type="button" class="btn small block" onClick={() => setShowAll(!showAll)}>{showAll ? 'Réduire' : `Tout afficher (${list.length})`}</button>}
        </div>
      )}
    </div>
  );
}
