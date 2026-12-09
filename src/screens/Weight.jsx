import { useState } from 'preact/hooks';
import { store } from '../store.js';
import { weightList, fmtNum, fmtShort, addDays, bmi, parseWeightCsv, parseNumber } from '../logic.js';
import { useStore, useToday, Icon, toast } from '../ui.jsx';

const RANGES = [['1m', '1 mois', 31], ['3m', '3 mois', 92], ['1y', '1 an', 366], ['all', 'Tout', null]];

function Chart({ points, target }) {
  if (points.length < 2) return <div class="small muted" style="padding: 20px 0">La courbe apparaîtra dès 2 pesées.</div>;
  const W = 320, H = 130, P = 6;
  const kgs = points.map((p) => p.kg).concat(target ? [target] : []);
  const min = Math.min(...kgs) - 0.5, max = Math.max(...kgs) + 0.5;
  const t0 = new Date(points[0].key).getTime(), t1 = new Date(points[points.length - 1].key).getTime();
  const x = (k) => P + ((new Date(k).getTime() - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
  const y = (kg) => P + (1 - (kg - min) / (max - min)) * (H - 2 * P);
  const line = points.map((p) => `${x(p.key).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Courbe du poids, de ${fmtNum(points[0].kg)} à ${fmtNum(last.kg)} kg`}>
      {target && <>
        <line x1="0" x2={W} y1={y(target)} y2={y(target)} stroke="#0B6B50" stroke-width="1.5" stroke-dasharray="5 4" />
        <text x={W - 2} y={y(target) - 5} text-anchor="end" font-size="11" fill="#0B6B50">objectif {fmtNum(target)} kg</text>
      </>}
      <polyline points={line} fill="none" stroke="#15191C" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx={x(last.key)} cy={y(last.kg)} r="5" fill="#15191C" />
      <text x="2" y={H - 2} font-size="10" fill="#4A5157">{fmtShort(points[0].key)}</text>
      <text x={W - 2} y={H - 2} font-size="10" fill="#4A5157" text-anchor="end">{fmtShort(last.key)}</text>
    </svg>
  );
}

export function Weight() {
  const data = useStore();
  const today = useToday();
  const [range, setRange] = useState('3m');
  const [adding, setAdding] = useState(false);
  const [kgText, setKgText] = useState('');
  const [dateKey, setDateKey] = useState(today.key);
  const [preview, setPreview] = useState(null);
  const [showAll, setShowAll] = useState(false);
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
        <div class="row" style="flex-wrap: wrap; gap: 6px">
          {RANGES.map(([id, label]) => (
            <button type="button" key={id} class="btn small" style={range === id ? 'background: var(--ink); color: #fff; border-color: var(--ink); border-radius: 999px' : 'border-radius: 999px'} aria-pressed={range === id} onClick={() => setRange(id)}>{label}</button>
          ))}
        </div>
        <Chart points={shown} target={p.targetKg} />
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
