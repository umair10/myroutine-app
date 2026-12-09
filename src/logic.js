// Logique pure (sans interface) : dates, routines, statistiques, import CSV.

export const MEALS = [
  { id: 'breakfast', label: 'Petit-déjeuner', short: 'Petit-déj.' },
  { id: 'lunch', label: 'Déjeuner', short: 'Déjeuner' },
  { id: 'dinner', label: 'Dîner', short: 'Dîner' }
];

export const QTYS = [
  { id: 'none', label: 'Pas du tout', short: '0' },
  { id: 'little', label: 'Très peu', short: '−' },
  { id: 'normal', label: 'Normal', short: 'N' },
  { id: 'more', label: 'Un peu plus', short: '+' }
];

// Jours ISO : 1 = lundi … 7 = dimanche
export const DAYS = [
  { n: 1, short: 'L', label: 'Lundi', abbr: 'Lun' },
  { n: 2, short: 'M', label: 'Mardi', abbr: 'Mar' },
  { n: 3, short: 'M', label: 'Mercredi', abbr: 'Mer' },
  { n: 4, short: 'J', label: 'Jeudi', abbr: 'Jeu' },
  { n: 5, short: 'V', label: 'Vendredi', abbr: 'Ven' },
  { n: 6, short: 'S', label: 'Samedi', abbr: 'Sam' },
  { n: 7, short: 'D', label: 'Dimanche', abbr: 'Dim' }
];

const pad = (n) => String(n).padStart(2, '0');

/** Date locale -> 'YYYY-MM-DD' */
export function toKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'YYYY-MM-DD' -> Date locale à midi (évite les soucis d'heure d'été) */
export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

/** Jour ISO (1 = lundi … 7 = dimanche) */
export function isoDay(key) {
  const g = fromKey(key).getDay();
  return g === 0 ? 7 : g;
}

/** Lundi de la semaine qui contient key */
export function mondayOf(key) {
  return addDays(key, 1 - isoDay(key));
}

export function weekKeys(key) {
  const mon = mondayOf(key);
  return [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(mon, i));
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function fmtLong(key) {
  const d = fromKey(key);
  return `${DAYS[isoDay(key) - 1].label} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;
}

export function fmtShort(key) {
  const d = fromKey(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function fmtNum(n, digits = 1) {
  return Number(n).toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Une routine est-elle active ce jour-là (période) ? */
export function routineActiveOn(r, key) {
  if (r.startDate && key < r.startDate) return false;
  if (r.endDate && key > r.endDate) return false;
  return true;
}

/** Séances prévues pour un jour : [{ routine, slot }] triées par heure */
export function sessionsOn(routines, key) {
  const day = isoDay(key);
  const out = [];
  for (const r of routines) {
    if (!routineActiveOn(r, key)) continue;
    for (const slot of r.slots || []) {
      if (slot.day === day) out.push({ routine: r, slot, id: `${r.id}@${slot.day}` });
    }
  }
  return out.sort((a, b) => (a.slot.start || '').localeCompare(b.slot.start || ''));
}

/** Prochaine séance après (key, heure) sur 60 jours */
export function nextSession(routines, key, time) {
  for (let i = 0; i < 60; i++) {
    const k = addDays(key, i);
    for (const s of sessionsOn(routines, k)) {
      if (i === 0 && (s.slot.start || '') <= time) continue;
      return { key: k, ...s };
    }
  }
  return null;
}

/** Statut d'une routine par rapport à aujourd'hui */
export function routineStatus(r, today) {
  if (r.endDate && r.endDate < today) return 'done';
  if (r.startDate && r.startDate > today) return 'upcoming';
  return 'active';
}

export function treatsOf(meal) {
  return (meal?.sugar || 0) + (meal?.fried || 0);
}

export function dayStats(day, routines, key) {
  const meals = MEALS.map((m) => day?.meals?.[m.id]).filter((m) => m && m.qty);
  const scores = meals.filter((m) => typeof m.score === 'number').map((m) => m.score);
  const planned = sessionsOn(routines, key);
  const done = planned.filter((s) => day?.sessions?.[s.id]);
  return {
    mealsDone: meals.length,
    avgScore: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    sugar: meals.reduce((a, m) => a + (m.sugar || 0), 0),
    fried: meals.reduce((a, m) => a + (m.fried || 0), 0),
    planned: planned.length,
    done: done.length
  };
}

export function weekStats(days, routines, key) {
  const keys = weekKeys(key);
  let scoreSum = 0, scoreN = 0, sugar = 0, fried = 0, planned = 0, done = 0;
  for (const k of keys) {
    const day = days[k];
    const s = dayStats(day, routines, k);
    sugar += s.sugar; fried += s.fried; planned += s.planned; done += s.done;
    for (const m of MEALS) {
      const meal = day?.meals?.[m.id];
      if (meal && typeof meal.score === 'number') { scoreSum += meal.score; scoreN++; }
    }
  }
  return { keys, avgScore: scoreN ? scoreSum / scoreN : null, sugar, fried, treats: sugar + fried, planned, done };
}

/** Liste triée des pesées [{ key, kg }] */
export function weightList(weights) {
  return Object.entries(weights || {})
    .filter(([, v]) => v && typeof v.kg === 'number')
    .map(([key, v]) => ({ key, kg: v.kg }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

export function bmi(kg, heightCm) {
  if (!kg || !heightCm) return null;
  const m = heightCm / 100;
  return kg / (m * m);
}

// ---------- Import CSV (export Withings ou fichier simple date ; poids) ----------

function splitCsvLine(line, sep) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Convertit une date texte en 'YYYY-MM-DD' (ISO, JJ/MM/AAAA, JJ-MM-AAAA, JJ.MM.AAAA) */
export function parseDateText(s) {
  if (!s) return null;
  s = s.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  return null;
}

export function parseNumber(s) {
  if (s == null) return null;
  const t = String(s).trim().replace(/\s/g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * Lit un CSV de pesées. Retourne { rows: [{key, kg}], skipped, error }.
 * Une seule pesée par jour : la première rencontrée dans l'ordre chronologique du fichier
 * (Withings liste la plus récente en premier, on garde donc la dernière de la journée).
 */
export function parseWeightCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], skipped: 0, error: 'Le fichier est vide.' };
  const head = lines[0];
  const sep = [';', ',', '\t'].map((c) => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const cols = splitCsvLine(head, sep).map((c) => c.toLowerCase());
  const di = cols.findIndex((c) => c.includes('date'));
  let wi = cols.findIndex((c) => c.includes('weight') || c.includes('poids'));
  if (di < 0 || wi < 0) {
    return { rows: [], skipped: 0, error: 'Colonnes introuvables : il faut une colonne « Date » et une colonne « Poids » ou « Weight ».' };
  }
  const lbs = cols[wi].includes('lb');
  const byDay = new Map();
  let skipped = 0;
  for (const line of lines.slice(1)) {
    const parts = splitCsvLine(line, sep);
    const key = parseDateText(parts[di]);
    let kg = parseNumber(parts[wi]);
    if (!key || kg == null || kg <= 0) { skipped++; continue; }
    if (lbs) kg = kg * 0.45359237;
    kg = Math.round(kg * 10) / 10;
    if (!byDay.has(key)) byDay.set(key, kg);
  }
  const rows = [...byDay.entries()].map(([key, kg]) => ({ key, kg })).sort((a, b) => a.key.localeCompare(b.key));
  return { rows, skipped, error: rows.length ? null : 'Aucune pesée lisible dans le fichier.' };
}

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export const DEFAULT_SETTINGS = {
  notifications: {
    weight: { enabled: true, slots: [{ day: 7, time: '10:00' }, { day: 1, time: '10:00' }] },
    session: { enabled: true, delayMin: 60 },
    meals: { enabled: true, breakfast: '10:30', lunch: '14:30', dinner: '21:30' }
  }
};

export function deepClone(v) {
  return JSON.parse(JSON.stringify(v));
}
