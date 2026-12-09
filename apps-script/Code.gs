/**
 * MyRoutine – notifications « saisie manquante ».
 * À coller dans un projet Google Apps Script (script.google.com) créé avec TON COMPTE GOOGLE PERSO,
 * le même que celui qui possède le projet Firebase.
 *
 * Installation :
 *  1. Remplace PROJECT_ID ci-dessous par l'identifiant de ton projet Firebase.
 *  2. Exécute une fois la fonction « installer » et accepte les autorisations.
 *  3. C'est tout : le script tourne seul toutes les 15 minutes.
 */
const PROJECT_ID = 'myroutine-7cf8f';

const BASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents';
const WINDOW_MIN = 180; // une notification en retard de plus de 3 h n'est plus envoyée
const MEAL_LABELS = { breakfast: 'petit-déjeuner', lunch: 'déjeuner', dinner: 'dîner' };

function installer() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('verifier').timeBased().everyMinutes(15).create();
  verifier();
  Logger.log('Installé : vérification toutes les 15 minutes.');
}

function verifier() {
  const users = listDocs_('users');
  users.forEach(function (u) {
    try { verifierUtilisateur_(u.id); } catch (e) { Logger.log('Erreur ' + u.id + ' : ' + e); }
  });
  nettoyerJournal_();
}

function verifierUtilisateur_(uid) {
  const root = 'users/' + uid;
  const settings = getDoc_(root + '/meta/settings') || {};
  const n = settings.notifications;
  if (!n) return;
  const tz = settings.timezone || 'Europe/Paris';
  const now = new Date();
  const today = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  const nowMin = toMin_(Utilities.formatDate(now, tz, 'HH:mm'));
  const dow = Number(Utilities.formatDate(now, tz, 'u')); // 1 = lundi … 7 = dimanche
  const due = function (min) { return min <= nowMin && nowMin - min < WINDOW_MIN; };
  const messages = [];
  let day; // chargé à la demande
  const getDay = function () { if (day === undefined) day = getDoc_(root + '/days/' + today) || {}; return day; };

  // Pesée manquante
  if (n.weight && n.weight.enabled) {
    (n.weight.slots || []).forEach(function (s) {
      const id = 'poids-' + s.day + '-' + s.time;
      if (s.day === dow && due(toMin_(s.time)) && !dejaEnvoye_(uid, today, id)) {
        if (!getDoc_(root + '/weights/' + today)) {
          messages.push({ id: id, title: 'Pesée du jour', body: "Pas encore de pesée aujourd'hui. Monte sur la balance ?", url: './#/weight' });
        } else marquer_(uid, today, id);
      }
    });
  }

  // Repas non saisis
  if (n.meals && n.meals.enabled) {
    ['breakfast', 'lunch', 'dinner'].forEach(function (m) {
      const t = n.meals[m];
      const id = 'repas-' + m;
      if (t && due(toMin_(t)) && !dejaEnvoye_(uid, today, id)) {
        const meal = getDay().meals && getDay().meals[m];
        if (!meal || !meal.qty) {
          messages.push({ id: id, title: 'Repas à renseigner', body: 'Comment s\'est passé ton ' + MEAL_LABELS[m] + ' ?', url: './#/meal/' + today + '/' + m });
        } else marquer_(uid, today, id);
      }
    });
  }

  // Séances prévues non cochées
  if (n.session && n.session.enabled) {
    const delay = Number(n.session.delayMin || 60);
    listDocs_(root + '/routines').forEach(function (r) {
      const d = r.data;
      if (d.startDate && today < d.startDate) return;
      if (d.endDate && today > d.endDate) return;
      (d.slots || []).forEach(function (s) {
        if (s.day !== dow) return;
        const sid = r.id + '@' + s.day;
        const id = 'seance-' + sid;
        const fin = toMin_(s.end || s.start) + (s.end ? 0 : 60) + delay;
        if (fin < 1440 && due(fin) && !dejaEnvoye_(uid, today, id)) {
          const done = getDay().sessions && getDay().sessions[sid];
          if (!done) {
            messages.push({ id: id, title: 'Séance à cocher', body: (d.name || 'Ta séance') + ' : as-tu fait ta séance ?', url: './#/today' });
          } else marquer_(uid, today, id);
        }
      });
    });
  }

  if (!messages.length) return;
  const tokens = listDocs_(root + '/tokens');
  messages.forEach(function (msg) {
    tokens.forEach(function (t) { envoyer_(root, t.id, msg); });
    marquer_(uid, today, msg.id);
  });
}

// ---------- Envoi (Firebase Cloud Messaging) ----------
function envoyer_(root, token, msg) {
  const res = UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/' + PROJECT_ID + '/messages:send', {
    method: 'post',
    contentType: 'application/json',
    headers: headers_(),
    muteHttpExceptions: true,
    payload: JSON.stringify({
      message: {
        token: token,
        data: { title: msg.title, body: msg.body, tag: msg.id, url: msg.url },
        webpush: { headers: { Urgency: 'high', TTL: '3600' } }
      }
    })
  });
  const code = res.getResponseCode();
  if (code === 404 || (code === 400 && /UNREGISTERED|INVALID_ARGUMENT/.test(res.getContentText()))) {
    // appareil désinscrit : on oublie son jeton
    UrlFetchApp.fetch(BASE + '/' + root + '/tokens/' + encodeURIComponent(token), { method: 'delete', headers: headers_(), muteHttpExceptions: true });
  } else if (code >= 300) {
    Logger.log('FCM ' + code + ' : ' + res.getContentText());
  }
}

// ---------- Firestore (API REST) ----------
function headers_() {
  return { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJECT_ID };
}

function getDoc_(path) {
  const res = UrlFetchApp.fetch(BASE + '/' + path, { headers: headers_(), muteHttpExceptions: true });
  if (res.getResponseCode() === 404) return null;
  if (res.getResponseCode() >= 300) throw new Error('Firestore ' + res.getResponseCode() + ' : ' + res.getContentText());
  return decodeFields_(JSON.parse(res.getContentText()).fields || {});
}

function listDocs_(path) {
  const out = [];
  let pageToken = '';
  do {
    const url = BASE + '/' + path + '?pageSize=300&showMissing=false' + (pageToken ? '&pageToken=' + pageToken : '');
    const res = UrlFetchApp.fetch(url, { headers: headers_(), muteHttpExceptions: true });
    if (res.getResponseCode() >= 300) throw new Error('Firestore ' + res.getResponseCode() + ' : ' + res.getContentText());
    const body = JSON.parse(res.getContentText());
    (body.documents || []).forEach(function (d) {
      out.push({ id: decodeURIComponent(d.name.split('/').pop()), data: decodeFields_(d.fields || {}) });
    });
    pageToken = body.nextPageToken || '';
  } while (pageToken);
  return out;
}

function decodeFields_(fields) {
  const o = {};
  Object.keys(fields).forEach(function (k) { o[k] = decodeValue_(fields[k]); });
  return o;
}

function decodeValue_(v) {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return decodeFields_(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue_);
  return null;
}

// ---------- Journal des envois (évite les doublons) ----------
function dejaEnvoye_(uid, date, id) {
  return PropertiesService.getScriptProperties().getProperty(['sent', uid, date, id].join('|')) !== null;
}

function marquer_(uid, date, id) {
  PropertiesService.getScriptProperties().setProperty(['sent', uid, date, id].join('|'), '1');
}

function nettoyerJournal_() {
  const props = PropertiesService.getScriptProperties();
  const limite = Utilities.formatDate(new Date(Date.now() - 3 * 86400000), 'UTC', 'yyyy-MM-dd');
  Object.keys(props.getProperties()).forEach(function (k) {
    const parts = k.split('|');
    if (parts[0] === 'sent' && parts[2] < limite) props.deleteProperty(k);
  });
}

function toMin_(hhmm) {
  const p = String(hhmm || '0:0').split(':');
  return Number(p[0]) * 60 + Number(p[1] || 0);
}

/** Pour tester : envoie une notification à tous tes appareils enregistrés. */
function testerNotification() {
  listDocs_('users').forEach(function (u) {
    listDocs_('users/' + u.id + '/tokens').forEach(function (t) {
      envoyer_('users/' + u.id, t.id, { id: 'test', title: 'MyRoutine', body: 'Les notifications fonctionnent.', url: './' });
    });
  });
}
