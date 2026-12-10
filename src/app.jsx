import { render } from 'preact';
import { store } from './store.js';
import { useStore, useRoute, Toast, Icon } from './ui.jsx';
import { Today } from './screens/Today.jsx';
import { Meal } from './screens/Meal.jsx';
import { Routines, RoutineEdit } from './screens/Routines.jsx';
import { Weight } from './screens/Weight.jsx';
import { Week } from './screens/Week.jsx';
import { Workout } from './screens/Workout.jsx';
import { Progress } from './screens/Progress.jsx';
import { ProgramEdit } from './screens/Programs.jsx';
import { Profile, Notifications } from './screens/Settings.jsx';
import './style.css';

const TABS = [
  ['today', "Aujourd'hui", 'calendar', ['today', 'day', 'meal', 'workout']],
  ['routines', 'Sport', 'repeat', ['routines', 'routine', 'program']],
  ['weight', 'Poids', 'trend', ['weight', 'profile', 'notifications']],
  ['week', 'Bilan', 'bars', ['week', 'progress']]
];

function Screen({ route }) {
  const [name, a, b] = route;
  switch (name) {
    case 'day': return <Today dateKey={a} />;
    case 'meal': return <Meal key={a + b} dateKey={a} mealId={b} />;
    case 'routines': return <Routines />;
    case 'routine': return <RoutineEdit key={a} id={a} />;
    case 'weight': return <Weight />;
    case 'profile': return <Profile />;
    case 'notifications': return <Notifications />;
    case 'week': return <Week dateKey={a} />;
    case 'progress': return <Progress />;
    case 'program': return <ProgramEdit key={a} id={a} />;
    case 'workout': return <Workout key={a + b} dateKey={a} wid={b} />;
    default: return <Today />;
  }
}

function Login() {
  return (
    <div class="main stack" style="max-width: 420px; padding-top: 18vh; text-align: center">
      <img src="icon-192.png" width="96" height="96" alt="" style="margin: 0 auto; border-radius: 22px" />
      <h1>MyRoutine</h1>
      <p class="muted">Tes routines sportives, tes repas et ton poids, synchronisés sur tous tes appareils.</p>
      {store.denied && <div class="banner error" role="alert">Accès refusé pour {store.denied}. Cette application est privée.</div>}
      <button type="button" class="btn primary big block" onClick={() => store.signIn().catch((e) => alert(e.message))}>Se connecter avec Google</button>
    </div>
  );
}

function App() {
  useStore();
  const route = useRoute();
  if (store.mode === 'firebase' && store.ready && !store.user) return <Login />;
  if (!store.ready) return <div class="main center muted" style="padding-top: 30vh">Chargement…</div>;
  return (
    <div class="app">
      <nav class="nav" aria-label="Navigation principale">
        <div class="side-brand">MyRoutine</div>
        {TABS.map(([id, label, icon, owns]) => (
          <a key={id} href={'#/' + id} class={owns.includes(route[0]) || (id === 'today' && !route[0]) ? 'on' : ''} aria-current={owns.includes(route[0]) ? 'page' : undefined}>
            <Icon name={icon} />{label}
          </a>
        ))}
      </nav>
      <main class="main">
        {store.mode === 'local' && route[0] === 'today' && <div class="banner" style="margin-bottom: 14px">Mode local : les données restent sur cet appareil tant que la connexion Firebase n'est pas configurée.</div>}
        {store.syncError && <div class="banner error" style="margin-bottom: 14px">Synchronisation : {store.syncError}</div>}
        <Screen route={route} />
      </main>
      <Toast />
    </div>
  );
}

render(<App />, document.getElementById('app'));
store.start();

// Mises à jour : on vérifie s'il existe une nouvelle version à chaque retour dans l'app,
// et on recharge automatiquement dès qu'elle est installée.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then((reg) => {
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 30 * 60 * 1000);
  });
}
