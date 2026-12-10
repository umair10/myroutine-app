// Couche de données : mode local (navigateur) ou Firebase (synchronisé).
// Les données sont toutes chargées en mémoire (usage perso : quelques milliers de documents au plus).
//
// Structure (Firestore : users/{uid}/...)
//   meta/profile        { name, heightCm, birthDate, targetKg, treatsMaxWeek }
//   meta/settings       { notifications: {...}, timezone }
//   routines/{id}       { name, slots: [{ day, start, end }], startDate, endDate }
//   days/{YYYY-MM-DD}   { meals: { breakfast: { qty, score, sugar, fried, comment } ... }, sessions: { 'routineId@day': true } }
//   weights/{YYYY-MM-DD}{ kg }
//   programs/{id}       { name, exercises: [{ exId, sets, min, km }] }   (programmes d'exercices réutilisables)
//   exercises/{id}      { name, kind, weighted, hidden }   (catalogue perso, en plus des exercices par défaut)
//   days/{date}.workouts/{wid} { routineId, name, exercises: [{ exId, sets: [{ reps, kg } | { sec }], min, km }], at }
//   tokens/{token}      { createdAt, ua }   (notifications)

import { firebaseConfig } from './config.js';

const LOCAL_KEY = 'myroutine-data-v1';
const COLLECTIONS = ['routines', 'days', 'weights', 'exercises', 'programs'];

function emptyData() {
  return { profile: {}, settings: {}, routines: {}, days: {}, weights: {}, exercises: {}, programs: {} };
}

function isObj(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

export function deepMerge(target, src) {
  const out = { ...(target || {}) };
  for (const [k, v] of Object.entries(src)) {
    out[k] = isObj(v) && isObj(out[k]) ? deepMerge(out[k], v) : v;
  }
  return out;
}

class Store {
  constructor() {
    this.data = emptyData();
    this.listeners = new Set();
    this.mode = firebaseConfig ? 'firebase' : 'local';
    this.user = null;
    this.ready = false;
    this.syncError = null;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.version = (this.version || 0) + 1;
    for (const fn of this.listeners) fn();
  }

  // ---------- démarrage ----------
  async start() {
    if (this.mode === 'local') {
      try {
        this.data = { ...emptyData(), ...JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') };
      } catch {
        this.data = emptyData();
      }
      this.user = { local: true, displayName: 'Mode local' };
      this.ready = true;
      this.emit();
      return;
    }
    const fb = await import('./firebase.js');
    this.fb = fb;
    fb.onUser((user) => {
      this.unlisten?.();
      this.user = user;
      this.data = emptyData();
      if (!user) {
        this.ready = true;
        this.emit();
        return;
      }
      this.ready = false;
      this.emit();
      let pending = COLLECTIONS.length + 2;
      const loaded = () => {
        if (--pending === 0) { this.ready = true; }
        this.emit();
      };
      const unsubs = [];
      for (const col of COLLECTIONS) {
        let first = true;
        unsubs.push(fb.listenCollection(user.uid, col, (docs) => {
          this.data[col] = docs;
          if (first) { first = false; loaded(); } else this.emit();
        }, (e) => this.onListenError(e)));
      }
      for (const name of ['profile', 'settings']) {
        let first = true;
        unsubs.push(fb.listenDoc(user.uid, 'meta', name, (doc) => {
          this.data[name] = doc || {};
          if (first) { first = false; loaded(); } else this.emit();
        }, (e) => this.onListenError(e)));
      }
      this.unlisten = () => unsubs.forEach((u) => u());
    });
  }

  onListenError(e) {
    if (e.code === 'permission-denied') {
      // Compte non autorisé par les règles Firestore : on refuse l'accès et on déconnecte.
      this.denied = this.user?.email || 'ce compte';
      this.fb?.signOut();
      return;
    }
    this.syncError = e.message;
    this.emit();
  }

  signIn() { this.denied = null; return this.fb?.signIn(); }
  signOut() { return this.fb?.signOut(); }

  saveLocal() {
    if (this.mode === 'local') localStorage.setItem(LOCAL_KEY, JSON.stringify(this.data));
  }

  // ---------- écriture ----------
  // Mise à jour immédiate en mémoire puis écriture (Firestore met en file d'attente hors connexion).
  _write(col, id, patch, { replace = false } = {}) {
    const isMeta = col === 'meta';
    const bucket = isMeta ? id : col;
    if (isMeta) this.data[bucket] = replace ? patch : deepMerge(this.data[bucket], patch);
    else this.data[col] = { ...this.data[col], [id]: replace ? patch : deepMerge(this.data[col][id], patch) };
    this.saveLocal();
    this.emit();
    if (this.mode === 'firebase' && this.user) {
      this.fb.writeDoc(this.user.uid, col, id, patch, replace).catch((e) => this.onListenError(e));
    }
  }

  _delete(col, id) {
    const copy = { ...this.data[col] };
    delete copy[id];
    this.data[col] = copy;
    this.saveLocal();
    this.emit();
    if (this.mode === 'firebase' && this.user) {
      this.fb.deleteDoc(this.user.uid, col, id).catch((e) => this.onListenError(e));
    }
  }

  setProfile(patch) { this._write('meta', 'profile', patch); }
  setSettings(settings) { this._write('meta', 'settings', settings, { replace: true }); }

  saveRoutine(r) {
    this._write('routines', r.id, r, { replace: true });
  }
  deleteRoutine(id) { this._delete('routines', id); }

  saveMeal(key, mealId, meal) {
    // remplace entièrement le repas (pas de fusion des anciens champs)
    const day = this.data.days[key] || {};
    const next = { ...day, meals: { ...(day.meals || {}), [mealId]: meal } };
    this._write('days', key, next, { replace: true });
  }

  setSessionDone(key, sessionId, done) {
    const day = this.data.days[key] || {};
    const next = { ...day, sessions: { ...(day.sessions || {}), [sessionId]: done } };
    this._write('days', key, next, { replace: true });
  }

  /** Enregistre le détail d'une séance. sessionId (séance prévue) est alors aussi cochée « fait ». */
  saveWorkout(key, wid, workout, sessionId) {
    const day = this.data.days[key] || {};
    const next = { ...day, workouts: { ...(day.workouts || {}), [wid]: workout } };
    if (sessionId) next.sessions = { ...(day.sessions || {}), [sessionId]: true };
    this._write('days', key, next, { replace: true });
  }

  deleteWorkout(key, wid) {
    const day = this.data.days[key] || {};
    const workouts = { ...(day.workouts || {}) };
    delete workouts[wid];
    this._write('days', key, { ...day, workouts }, { replace: true });
  }

  saveProgram(p) {
    this._write('programs', p.id, p, { replace: true });
  }
  deleteProgram(id) { this._delete('programs', id); }

  saveExercise(id, ex) { this._write('exercises', id, ex, { replace: true }); }

  saveWeight(key, kg) { this._write('weights', key, { kg }, { replace: true }); }
  deleteWeight(key) { this._delete('weights', key); }

  async importWeights(rows) {
    for (const r of rows) this.data.weights = { ...this.data.weights, [r.key]: { kg: r.kg } };
    this.saveLocal();
    this.emit();
    if (this.mode === 'firebase' && this.user) await this.fb.batchWeights(this.user.uid, rows);
  }

  exportAll() {
    return JSON.stringify({ exportedAt: new Date().toISOString(), ...this.data }, null, 2);
  }

  async registerPush() {
    if (this.mode !== 'firebase' || !this.user) throw new Error('Les notifications demandent la connexion Firebase.');
    return this.fb.registerPush(this.user.uid);
  }
}

export const store = new Store();
