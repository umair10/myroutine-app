import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isoDay, mondayOf, sessionsOn, routineStatus, parseWeightCsv, weekStats, nextSession, parseDateText } from '../src/logic.js';

const muscu = { id: 'm', name: 'Musculation haut du corps', slots: [{ day: 2, start: '17:00', end: '18:00' }, { day: 4, start: '21:00', end: '22:00' }], startDate: '2026-12-01', endDate: null };
const cardio = { id: 'c', name: 'Cardio', slots: [{ day: 7, start: '10:00', end: '12:00' }], startDate: '2026-12-01', endDate: '2027-01-14' };
const foot = { id: 'f', name: 'Foot', slots: [{ day: 7, start: '09:00', end: '11:00' }], startDate: '2027-01-15', endDate: null };
const all = [muscu, cardio, foot];

test('jours ISO', () => {
  assert.equal(isoDay('2026-12-15'), 2); // mardi
  assert.equal(isoDay('2026-12-20'), 7); // dimanche
  assert.equal(mondayOf('2026-12-20'), '2026-12-14');
  assert.equal(mondayOf('2026-12-14'), '2026-12-14');
});

test('routines avec période : cardio jusqu au 14 janvier puis foot', () => {
  assert.deepEqual(sessionsOn(all, '2027-01-10').map((s) => s.routine.name), ['Cardio']);
  assert.deepEqual(sessionsOn(all, '2027-01-17').map((s) => s.routine.name), ['Foot']);
  assert.deepEqual(sessionsOn(all, '2026-12-15').map((s) => s.slot.start), ['17:00']);
  assert.deepEqual(sessionsOn(all, '2026-12-17').map((s) => s.slot.start), ['21:00']);
  assert.equal(sessionsOn(all, '2026-11-24').length, 0);
  assert.equal(routineStatus(foot, '2026-12-15'), 'upcoming');
  assert.equal(routineStatus(cardio, '2027-02-01'), 'done');
});

test('prochaine séance', () => {
  const n = nextSession(all, '2026-12-15', '18:30');
  assert.equal(n.key, '2026-12-17');
  assert.equal(n.slot.start, '21:00');
});

test('import Withings (le plus récent en premier, plusieurs pesées par jour)', () => {
  const csv = 'Date,"Weight (kg)","Fat mass (kg)","Bone mass (kg)","Muscle mass (kg)","Hydration (kg)",Comments\n' +
    '"2026-11-30 08:02:11",82.4,,,,,\n"2026-11-30 07:01:00",82.9,,,,,\n"2026-11-28 07:00:00",83.1,20.1,,,,\n"2026-11-27 07:00:00",,,,,,\n';
  const r = parseWeightCsv(csv);
  assert.equal(r.error, null);
  assert.deepEqual(r.rows, [{ key: '2026-11-28', kg: 83.1 }, { key: '2026-11-30', kg: 82.4 }]);
  assert.equal(r.skipped, 1);
});

test('import CSV français (point-virgule, virgule décimale, JJ/MM/AAAA)', () => {
  const r = parseWeightCsv('Date;Poids\n03/01/2025;85,5\n04/01/2025;85,2\n');
  assert.deepEqual(r.rows, [{ key: '2025-01-03', kg: 85.5 }, { key: '2025-01-04', kg: 85.2 }]);
  assert.equal(parseDateText('2025-1-3'), '2025-01-03');
});

test('import refusé sans colonnes', () => {
  assert.ok(parseWeightCsv('a;b\n1;2').error);
});

test('stats de la semaine', () => {
  const days = {
    '2026-12-14': { meals: { breakfast: { qty: 'normal', score: 6, sugar: 2 }, lunch: { qty: 'normal', score: 8 }, dinner: { qty: 'little', score: 7 } } },
    '2026-12-15': { meals: { breakfast: { qty: 'normal', score: 7 }, lunch: { qty: 'more', score: 5, fried: 1 } }, sessions: { 'm@2': true } }
  };
  const w = weekStats(days, all, '2026-12-16');
  assert.equal(w.avgScore, 6.6);
  assert.equal(w.treats, 3);
  assert.equal(w.planned, 3);
  assert.equal(w.done, 1);
});
