// Configuration Firebase du projet (console Firebase > Paramètres du projet > Vos applications > Web).
// Ces valeurs ne sont pas secrètes : la sécurité repose sur les règles Firestore (firestore.rules).
// Tant que firebaseConfig vaut null, l'app fonctionne en « mode local » (données dans ce navigateur uniquement).
export const firebaseConfig = import.meta.env.VITE_LOCAL_MODE ? null : {
  apiKey: 'AIzaSyDfRHfPUvLKHIvtCNvyWva0xjoFcoFfsDU',
  authDomain: 'myroutine-7cf8f.firebaseapp.com',
  projectId: 'myroutine-7cf8f',
  storageBucket: 'myroutine-7cf8f.firebasestorage.app',
  messagingSenderId: '511063473886',
  appId: '1:511063473886:web:66881582d56fe522dd4c4f'
};

// Clé publique des notifications (Cloud Messaging > Certificats Web Push).
export const vapidKey = 'BHX6JloenISL9k2A9G0g9Ly2vncDogVRGeR41LFdhqDlTE0lmwuUn5Px-w9GNa1B8y2CcdCl4l5LytkI5J8Nce8';
