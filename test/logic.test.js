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

test('exercices : catalogue, pré-remplissage et progression', async () => {
  const { catalog, lastExerciseEntry, lastWorkoutOfRoutine, weeklyProgress, monthlyProgress, workoutVolume } = await import('../src/logic.js');
  const cat = catalog({ 'perso-x': { name: 'Burpees', kind: 'reps' }, tapis: { hidden: true } });
  assert.ok(cat.find((e) => e.id === 'pompes'));
  assert.ok(cat.find((e) => e.name === 'Burpees'));
  assert.ok(!cat.find((e) => e.id === 'tapis'));
  const days = {
    '2026-12-01': { sessions: { 'm@2': true }, workouts: { 'm@2': { routineId: 'm', name: 'Muscu', exercises: [{ exId: 'pompes', sets: [{ reps: 15 }, { reps: 12 }] }, { exId: 'velo', min: 20 }] } } },
    '2026-12-08': { sessions: { 'm@2': true }, workouts: { 'm@2': { routineId: 'm', name: 'Muscu', exercises: [{ exId: 'pompes', sets: [{ reps: 10 }] }] } } },
    '2026-12-10': { workouts: { 'libre-a': { name: 'Libre', exercises: [{ exId: 'gainage', sets: [{ sec: 60 }] }] } }, sessions: { 'c@7': true } }
  };
  assert.deepEqual(lastExerciseEntry(days, 'pompes', '2026-12-09').sets, [{ reps: 10 }]);
  assert.equal(lastWorkoutOfRoutine(days, 'm', '2026-12-08').exercises.length, 2);
  assert.deepEqual(workoutVolume(days['2026-12-01'].workouts['m@2']), { exercises: 2, sets: 2, reps: 27, holdSec: 0, cardioMin: 20 });
  const w = weeklyProgress(days, '2026-12-10', 3);
  assert.deepEqual(w.map((x) => x.count), [0, 1, 3]);
  assert.equal(w[1].setsPerSession, 2);
  assert.equal(w[2].detailed, 2);
  const m = monthlyProgress(days, '2026-12-10', 2);
  assert.deepEqual(m.map((x) => x.count), [0, 4]);
});

test('verdict de la journée', async () => {
  const { dayVerdict } = await import('../src/logic.js');
  assert.equal(dayVerdict({ mealsDone: 3, avgScore: 7.3, sugar: 0, fried: 0 }).id, 'good');
  assert.equal(dayVerdict({ mealsDone: 3, avgScore: 7.3, sugar: 1, fried: 0 }).id, 'mid');
  assert.equal(dayVerdict({ mealsDone: 2, avgScore: 5, sugar: 0, fried: 1 }).id, 'mid');
  assert.equal(dayVerdict({ mealsDone: 2, avgScore: 6, sugar: 1, fried: 1 }).id, 'bad');
  assert.equal(dayVerdict({ mealsDone: 0, avgScore: null, sugar: 0, fried: 0 }).id, 'empty');
});
