// Accès Firebase (chargé seulement si config.js contient une configuration).
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut as fbSignOut } from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, setDoc, deleteDoc as fbDeleteDoc, writeBatch
} from 'firebase/firestore';
import { firebaseConfig, vapidKey } from './config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Cache local : l'app fonctionne hors connexion et synchronise au retour du réseau.
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

export function onUser(cb) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      // Fiche racine : permet au script de notifications de trouver l'utilisateur.
      setDoc(doc(db, 'users', user.uid), { email: user.email || null, lastSeen: new Date().toISOString() }, { merge: true }).catch(() => {});
    }
    cb(user);
  });
}

export async function signIn() {
  const provider = new GoogleAuthProvider();
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
    } else throw e;
  }
}

export function signOut() {
  return fbSignOut(auth);
}

const userCol = (uid, col) => collection(db, 'users', uid, col);
const userDoc = (uid, col, id) => doc(db, 'users', uid, col, id);

export function listenCollection(uid, col, cb, onError) {
  return onSnapshot(userCol(uid, col), (snap) => {
    const out = {};
    snap.forEach((d) => { out[d.id] = (col === 'routines' || col === 'programs') ? { id: d.id, ...d.data() } : d.data(); });
    cb(out);
  }, onError);
}

export function listenDoc(uid, col, id, cb, onError) {
  return onSnapshot(userDoc(uid, col, id), (snap) => cb(snap.exists() ? snap.data() : null), onError);
}

export function writeDoc(uid, col, id, data, replace) {
  return setDoc(userDoc(uid, col, id), data, { merge: !replace });
}

export function deleteDoc(uid, col, id) {
  return fbDeleteDoc(userDoc(uid, col, id));
}

export async function batchWeights(uid, rows) {
  for (let i = 0; i < rows.length; i += 400) {
    const batch = writeBatch(db);
    for (const r of rows.slice(i, i + 400)) batch.set(userDoc(uid, 'weights', r.key), { kg: r.kg });
    await batch.commit();
  }
}

/** Active les notifications sur cet appareil et enregistre son jeton. */
export async function registerPush(uid) {
  if (!vapidKey) throw new Error('Clé de notifications (VAPID) absente de la configuration.');
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    throw new Error("Ce navigateur ne gère pas les notifications. Sur iPhone, installe d'abord l'app sur l'écran d'accueil.");
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications refusées dans les réglages du téléphone.');
  const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
  if (!(await isSupported())) throw new Error('Notifications non disponibles sur ce navigateur.');
  const registration = await navigator.serviceWorker.ready;
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: registration });
  await setDoc(userDoc(uid, 'tokens', token), {
    createdAt: new Date().toISOString(),
    ua: navigator.userAgent.slice(0, 200),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
  });
  return token;
}
