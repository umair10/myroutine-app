import { useState } from 'preact/hooks';
import { store } from '../store.js';
import { MEALS, QTYS, fmtLong } from '../logic.js';
import { useStore, Back, go, toast } from '../ui.jsx';

export function Meal({ dateKey, mealId }) {
  const data = useStore();
  const meal = MEALS.find((m) => m.id === mealId) || MEALS[0];
  const saved = data.days[dateKey]?.meals?.[meal.id];
  const [qty, setQty] = useState(saved?.qty || 'normal');
  const [score, setScore] = useState(saved?.score ?? 5);
  const [sugar, setSugar] = useState(saved?.sugar || 0);
  const [fried, setFried] = useState(saved?.fried || 0);
  const [comment, setComment] = useState(saved?.comment || '');
  const back = dateKey === undefined ? 'today' : `day/${dateKey}`;
  const skipped = qty === 'none';

  const save = () => {
    store.saveMeal(dateKey, meal.id, {
      qty,
      score: skipped ? null : score,
      sugar: skipped ? 0 : sugar,
      fried: skipped ? 0 : fried,
      comment: comment.trim(),
      at: new Date().toISOString()
    });
    toast(`${meal.label} enregistré`);
    go(back);
  };

  const remove = () => {
    store.saveMeal(dateKey, meal.id, null);
    go(back);
  };

  const scoreColor = score >= 7 ? 'var(--green)' : score >= 4 ? 'var(--amber)' : 'var(--red)';
  const treat = (label, hint, value, set) => (
    <div class="card row">
      <div class="grow"><div style="font-weight: 600">{label}</div><div class="tiny muted">{hint}</div></div>
      <div class="counter">
        <button type="button" class="icon-btn" aria-label={`Retirer : ${label}`} onClick={() => set(Math.max(0, value - 1))}>−</button>
        <strong aria-live="polite">{value}</strong>
        <button type="button" class="icon-btn plus" aria-label={`Ajouter : ${label}`} onClick={() => set(value + 1)}>+</button>
      </div>
    </div>
  );

  return (
    <div class="stack">
      <div class="row">
        <Back to={back} />
        <div><div class="small muted">{fmtLong(dateKey)}</div><h1 style="font-size: 24px">{meal.label}</h1></div>
      </div>

      <section class="stack-s">
        <h2>Quantité mangée</h2>
        <div class="choice-grid" role="radiogroup" aria-label="Quantité mangée">
          {QTYS.map((q) => (
            <button type="button" role="radio" aria-checked={qty === q.id} key={q.id} class={'choice ' + (qty === q.id ? 'on' : '')} onClick={() => setQty(q.id)}>{q.label}</button>
          ))}
        </div>
      </section>

      {!skipped && (
        <>
          <section class="stack-s">
            <div class="between">
              <h2><label for="score">Qualité diététique</label></h2>
              <div class="big-num" style={`font-size: 30px; color: ${scoreColor}`}>{score}<span style="font-size: 16px; color: var(--muted)">/10</span></div>
            </div>
            <input id="score" type="range" min="0" max="10" step="1" value={score} onInput={(e) => setScore(Number(e.currentTarget.value))} />
            <div class="between tiny muted"><span>0 · pas du tout diététique</span><span>10 · très diététique</span></div>
          </section>

          <section class="stack-s">
            <h2>Gourmandises prises</h2>
            {treat('Produit sucré', 'Sucre raffiné : gâteau, soda, bonbons…', sugar, setSugar)}
            {treat('Friture', 'Frites, beignets, panés…', fried, setFried)}
          </section>
        </>
      )}

      <div class="field">
        <label class="label" for="comment">Commentaire (facultatif)</label>
        <input id="comment" class="input" type="text" placeholder="Ex. resto avec des amis" value={comment} onInput={(e) => setComment(e.currentTarget.value)} />
      </div>

      <div class="sheet-foot stack-s">
        <button type="button" class="btn primary big block" onClick={save}>Enregistrer le {meal.label.toLowerCase()}</button>
        {saved && <button type="button" class="btn danger block" onClick={remove}>Effacer ce repas</button>}
      </div>
    </div>
  );
}
