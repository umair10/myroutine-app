import { useState } from 'preact/hooks';
import { store } from '../store.js';
import { DAYS, DEFAULT_SETTINGS, parseNumber, deepClone } from '../logic.js';
import { useStore, Back, go, toast } from '../ui.jsx';
import { exportCsv } from './Week.jsx';

export function Profile() {
  const data = useStore();
  const p = data.profile;
  const [name, setName] = useState(p.name || '');
  const [height, setHeight] = useState(p.heightCm ? String(p.heightCm) : '');
  const [birth, setBirth] = useState(p.birthDate || '');
  const [target, setTarget] = useState(p.targetKg ? String(p.targetKg).replace('.', ',') : '');
  const [treats, setTreats] = useState(p.treatsMaxWeek ? String(p.treatsMaxWeek) : '');

  const save = () => {
    store.setProfile({
      name: name.trim(),
      heightCm: parseNumber(height) || null,
      birthDate: birth || null,
      targetKg: parseNumber(target) || null,
      treatsMaxWeek: parseNumber(treats) || null
    });
    toast('Profil enregistré');
    go('weight');
  };

  return (
    <div class="stack">
      <div class="row"><Back to="weight" /><h1 style="font-size: 24px">Mon profil</h1></div>
      <div class="field"><label class="label" for="pname">Prénom ou surnom</label><input id="pname" class="input" value={name} onInput={(e) => setName(e.currentTarget.value)} /></div>
      <div class="row">
        <div class="field grow"><label class="label" for="ph">Taille (cm)</label><input id="ph" class="input" inputMode="numeric" placeholder="180" value={height} onInput={(e) => setHeight(e.currentTarget.value)} /></div>
        <div class="field grow"><label class="label" for="pb">Date de naissance</label><input id="pb" class="input" type="date" value={birth} onInput={(e) => setBirth(e.currentTarget.value)} /></div>
      </div>
      <div class="row">
        <div class="field grow"><label class="label" for="pt">Poids cible (kg)</label><input id="pt" class="input" inputMode="decimal" placeholder="78" value={target} onInput={(e) => setTarget(e.currentTarget.value)} /></div>
        <div class="field grow"><label class="label" for="pg">Gourmandises max / semaine</label><input id="pg" class="input" inputMode="numeric" placeholder="4" value={treats} onInput={(e) => setTreats(e.currentTarget.value)} /></div>
      </div>
      <button type="button" class="btn primary big block" onClick={save}>Enregistrer</button>

      <div class="card stack-s">
        <h2>Mes données</h2>
        <div class="small muted">{store.mode === 'local' ? 'Mode local : les données restent dans ce navigateur.' : `Synchronisées avec le compte ${store.user?.email || 'Google'}.`}</div>
        <button type="button" class="btn block" onClick={() => exportCsv(data)}>Exporter en CSV (tableur)</button>
        <button type="button" class="btn block" onClick={() => {
          const blob = new Blob([store.exportAll()], { type: 'application/json' });
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'myroutine-sauvegarde.json'; a.click();
        }}>Sauvegarde complète (JSON)</button>
        {store.mode === 'firebase' && <button type="button" class="btn danger block" onClick={() => store.signOut()}>Se déconnecter</button>}
        <div class="tiny muted center">Version du {__BUILD__} (UTC)</div>
      </div>
    </div>
  );
}

export function Notifications() {
  const data = useStore();
  const initial = deepClone(data.settings?.notifications || DEFAULT_SETTINGS.notifications);
  const [n, setN] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const upd = (section, patch) => setN({ ...n, [section]: { ...n[section], ...patch } });
  const setSlot = (i, patch) => upd('weight', { slots: n.weight.slots.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  const save = () => {
    store.setSettings({ ...(data.settings || {}), notifications: n, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    toast('Réglages enregistrés');
  };

  const enable = async () => {
    setBusy(true); setMsg(null);
    try {
      await store.registerPush();
      setMsg({ ok: true, text: 'Notifications activées sur cet appareil.' });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    }
    setBusy(false);
  };

  const sw = (section, label, sub) => (
    <label class="between" style="gap: 10px">
      <span><strong>{label}</strong><br /><span class="tiny muted">{sub}</span></span>
      <input type="checkbox" class="switch" checked={n[section].enabled} onChange={(e) => upd(section, { enabled: e.currentTarget.checked })} />
    </label>
  );

  return (
    <div class="stack">
      <div class="row"><Back to="weight" /><h1 style="font-size: 24px">Notifications</h1></div>
      <div class="small muted">Une notification part seulement si la saisie n'a pas été faite.</div>

      <div class="card stack-s">
        <strong>Cet appareil</strong>
        <div class="tiny muted">À faire une fois sur chaque appareil (téléphone, PC). Sur iPhone, installe d'abord l'app sur l'écran d'accueil.</div>
        <button type="button" class="btn dark block" disabled={busy || store.mode !== 'firebase'} onClick={enable}>{busy ? 'Activation…' : 'Activer les notifications ici'}</button>
        {store.mode !== 'firebase' && <div class="tiny muted">Disponible une fois l'app connectée à Firebase.</div>}
        {msg && <div class={msg.ok ? 'small' : 'error'} style={msg.ok ? 'color: var(--green)' : ''}>{msg.text}</div>}
      </div>

      <div class="card stack-s">
        {sw('weight', 'Pesée manquante', 'Si aucune pesée ce jour-là')}
        {n.weight.enabled && <>
          {n.weight.slots.map((s, i) => (
            <div class="row" key={i}>
              <select class="input compact grow" aria-label="Jour" value={s.day} onChange={(e) => setSlot(i, { day: Number(e.currentTarget.value) })}>
                {DAYS.map((d) => <option value={d.n} key={d.n}>{d.label}</option>)}
              </select>
              <input class="input compact" style="width: 110px" type="time" aria-label="Heure" value={s.time} onInput={(e) => setSlot(i, { time: e.currentTarget.value })} />
              <button type="button" class="icon-btn" aria-label="Supprimer ce créneau" onClick={() => upd('weight', { slots: n.weight.slots.filter((_, j) => j !== i) })}>×</button>
            </div>
          ))}
          <button type="button" class="btn small block" style="border-style: dashed; color: var(--green)" onClick={() => upd('weight', { slots: [...n.weight.slots, { day: 7, time: '10:00' }] })}>+ Ajouter un créneau</button>
        </>}
      </div>

      <div class="card stack-s">
        {sw('session', 'Séance non cochée', 'Après une séance prévue non marquée « fait »')}
        {n.session.enabled && (
          <label class="between small">Délai après la fin prévue
            <select class="input compact" style="width: 120px" value={n.session.delayMin} onChange={(e) => upd('session', { delayMin: Number(e.currentTarget.value) })}>
              {[15, 30, 60, 120, 180].map((m) => <option value={m} key={m}>{m < 60 ? `${m} min` : `${m / 60} h`}</option>)}
            </select>
          </label>
        )}
      </div>

      <div class="card stack-s">
        {sw('meals', 'Repas non saisi', 'Tous les jours, si le repas est vide')}
        {n.meals.enabled && (
          <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px">
            {[['breakfast', 'Petit-déj.'], ['lunch', 'Déjeuner'], ['dinner', 'Dîner']].map(([id, label]) => (
              <label class="field tiny" key={id}>{label}
                <input class="input compact" type="time" value={n.meals[id] || ''} onInput={(e) => upd('meals', { [id]: e.currentTarget.value })} />
              </label>
            ))}
          </div>
        )}
        <div class="tiny muted">Laisse une heure vide pour ne pas être notifié pour ce repas.</div>
      </div>

      <div class="sheet-foot"><button type="button" class="btn primary big block" onClick={save}>Enregistrer les réglages</button></div>
    </div>
  );
}
