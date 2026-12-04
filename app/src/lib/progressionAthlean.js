/* La progression des reps d'Athlean X (F-23).
   ==========================================

   Un graphique par exercice, séance après séance. Révisé par Martin le
   jour même de la livraison (2026-12-04), sur ses données réelles :
   **le tour 1 est la courbe, le tour 2 s'ajoute quand il a été fait.**

   Pourquoi pas les tours additionnés, premier arbitrage : la somme dépend
   du nombre de tours, et depuis F-22 il varie d'une séance à l'autre — une
   séance à un tour se lisait comme une chute de moitié. Pourquoi pas la
   moyenne : le tour 2 se fait fatigué, elle aurait puni les séances
   complètes. Le tour 1, lui, est fixe depuis F-22 (les seize, dans le même
   ordre, frais) : c'est la seule mesure prise dans les mêmes conditions à
   chaque séance. L'écart entre les deux tours dit l'endurance, en second.

   **Un 0 veut dire « pas fait »** (Martin, 2026-12-04), comme un champ
   vide : avant F-22, un tour 2 sauté se notait 0 dans une séance BUILD.
   Il ne donne pas de point.

   La liste d'un exercice au journal est dans l'ordre des passages : le
   premier est le tour 1, le second le tour 2. La clé est l'id du spec
   (« A-1.1 »), celle sous laquelle le journal écrit. Rangé comme la fiche,
   par bloc. */

import { compositionAthlean } from "../data/seancesAthlean.js";
import { entreeValide } from "./journalAthlean.js";

/* Un passage fait : un nombre strictement positif. 0, vide ou absent :
   pas fait. */
export const fait = (n) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null);

/* Les deux tours d'un exercice dans une séance, ou null si aucun n'a été
   fait. */
export function tours(liste) {
  if (!Array.isArray(liste)) return null;
  const tour1 = fait(liste[0]), tour2 = fait(liste[1]);
  return tour1 === null && tour2 === null ? null : { tour1, tour2 };
}

/* Les séances d'un workout, de la plus ancienne à la plus récente. La date
   départage, l'ordre d'écriture ensuite — comme `dernierWorkout`. */
export function seancesDu(entrees, workoutId) {
  return (entrees || [])
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => entreeValide(e) && e.workoutId === workoutId)
    .sort((a, b) => (a.e.date < b.e.date ? -1 : a.e.date > b.e.date ? 1 : a.i - b.i))
    .map(({ e }) => e);
}

/* Les points d'un exercice : une séance où il n'a été fait à aucun tour
   n'en donne pas — pas de zéro inventé. */
export function pointsDe(seances, sourceId) {
  return seances.flatMap((e) => {
    const t = tours(e.reps && e.reps[sourceId]);
    return t ? [{ date: e.date, mode: e.mode ?? null, ...t }] : [];
  });
}

/* L'écart du dernier tour 1 au tour 1 précédent, ou null avec moins de
   deux. */
export function ecart(points) {
  const t1 = points.map((p) => p.tour1).filter((n) => n !== null);
  return t1.length < 2 ? null : t1[t1.length - 1] - t1[t1.length - 2];
}

/* Tout l'écran d'un workout : combien de séances, combien avec des reps, et
   les blocs de la fiche avec les points de chaque exercice. */
export function progressionAthlean(entrees, workoutId) {
  const blocs = compositionAthlean(workoutId);
  if (!blocs) return null;
  const seances = seancesDu(entrees, workoutId);
  const avecReps = seances.filter((e) => e.reps && Object.values(e.reps).some((l) => tours(l))).length;
  return {
    workoutId,
    seances: seances.length,
    avecReps,
    blocs: blocs.map((b) => ({
      numero: b.numero,
      titre: b.titre,
      exercices: b.exercices.map((x) => {
        const points = pointsDe(seances, x.sourceId);
        const derniers = points.filter((p) => p.tour1 !== null);
        return { sourceId: x.sourceId, nom: x.nom, nameEn: x.nameEn, points,
          dernier: derniers.length ? derniers[derniers.length - 1].tour1 : null, ecart: ecart(points) };
      }),
    })),
  };
}

/* La géométrie d'une courbe, dans un cadre `largeur` × `hauteur` en unités
   SVG, marges comprises. Abscisse : le rang de la séance, à pas égaux — la
   question est « séance après séance », pas le calendrier. Ordonnée : du
   plus bas au plus haut des deux tours ; des valeurs toutes égales se
   posent à mi-hauteur, un point seul au centre. `y1` / `y2` valent null
   pour un tour pas fait. */
export function geometrie(points, { largeur = 300, hauteur = 64, marge = 14 } = {}) {
  const n = points.length;
  if (!n) return [];
  const vals = points.flatMap((p) => [p.tour1, p.tour2]).filter((v) => v !== null);
  const min = Math.min(...vals), max = Math.max(...vals);
  const x = (i) => (n === 1 ? largeur / 2 : marge + (i * (largeur - 2 * marge)) / (n - 1));
  const y = (v) => (v === null ? null
    : max === min ? hauteur / 2 : hauteur - marge - ((v - min) * (hauteur - 2 * marge)) / (max - min));
  return points.map((p, i) => ({ ...p, x: x(i), y1: y(p.tour1), y2: y(p.tour2) }));
}

/* Les records, pour le chrono (F-24, Martin, 2026-12-04) : pendant
   l'exercice, le plus haut déjà atteint donne un objectif pour la minute.
   **Un record par tour** — frais contre frais, fatigué contre fatigué : au
   tour 1 le meilleur tour 1, au tour 2 le meilleur tour 2. Même lecture
   que la courbe : 0 = pas fait, il ne fait pas de record. Toutes les
   séances du journal, A et B : l'id du spec porte déjà son workout.
     { "B-5.2": { tour1: 40, tour2: 45 } } */
export function records(entrees) {
  const r = {};
  (entrees || []).filter(entreeValide).forEach((e) => {
    Object.entries(e.reps || {}).forEach(([id, liste]) => {
      const t = tours(liste);
      if (!t) return;
      const cur = r[id] || (r[id] = { tour1: null, tour2: null });
      if (t.tour1 !== null && (cur.tour1 === null || t.tour1 > cur.tour1)) cur.tour1 = t.tour1;
      if (t.tour2 !== null && (cur.tour2 === null || t.tour2 > cur.tour2)) cur.tour2 = t.tour2;
    });
  });
  return r;
}

/* Le record d'une étape d'exercice du chrono, ou null. La phase dit le
   tour : `round2` est le tour 2, tout le reste le tour 1 — y compris le
   correctif qui clôturait les séances BUILD et DEFINE d'avant F-22, joué
   une seule fois. */
export function recordPour(recs, etape) {
  if (!recs || !etape || etape.t !== "exercice" || !etape.sourceId) return null;
  const r = recs[etape.sourceId];
  if (!r) return null;
  return etape.phase === "round2" ? r.tour2 : r.tour1;
}
