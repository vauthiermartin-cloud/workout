/* La progression des reps d'Athlean X (F-23).
   ==========================================

   Un graphique par exercice, séance après séance (arbitrage de Martin,
   2026-12-04). Un point est une séance du journal `workout.athlean` qui a
   des reps notés pour cet exercice ; sa valeur est la somme de ses passages
   — les tours additionnés, encore Martin —, les champs laissés vides
   (`null`) ignorés.

   Conséquence assumée : selon la suite choisie après le tour 1 (F-22), un
   même exercice est joué une ou deux fois, et la somme saute d'autant. Le
   nombre de passages notés reste donc sur le point (`passages`) : l'écran
   le montre pour qu'un « ×1 » après un « ×2 » ne se lise pas comme une
   régression.

   Rangé comme la fiche, par bloc : `compositionAthlean` donne les six blocs
   et leurs exercices, ce fichier ne fait qu'y accrocher les points. La clé
   est l'id du spec (« A-1.1 »), celle sous laquelle le journal écrit. */

import { compositionAthlean } from "../data/seancesAthlean.js";
import { entreeValide } from "./journalAthlean.js";

/* La somme des passages notés, ou null s'il n'y en a aucun. Un zéro saisi
   est une mesure, il compte. */
export function totalPassages(liste) {
  if (!Array.isArray(liste)) return null;
  const notes = liste.filter((n) => typeof n === "number" && Number.isFinite(n));
  return notes.length ? { total: notes.reduce((a, b) => a + b, 0), passages: notes.length } : null;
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

/* Les points d'un exercice : une séance qui ne l'a pas noté n'en donne pas
   — pas de zéro inventé, la courbe relie ce qui a été mesuré. */
export function pointsDe(seances, sourceId) {
  return seances.flatMap((e) => {
    const t = totalPassages(e.reps && e.reps[sourceId]);
    return t ? [{ date: e.date, mode: e.mode ?? null, ...t }] : [];
  });
}

/* L'écart du dernier point au précédent, ou null avec moins de deux points. */
export function ecart(points) {
  return points.length < 2 ? null : points[points.length - 1].total - points[points.length - 2].total;
}

/* Tout l'écran d'un workout : combien de séances, combien avec des reps, et
   les blocs de la fiche avec les points de chaque exercice. */
export function progressionAthlean(entrees, workoutId) {
  const blocs = compositionAthlean(workoutId);
  if (!blocs) return null;
  const seances = seancesDu(entrees, workoutId);
  const avecReps = seances.filter((e) => e.reps && Object.keys(e.reps).some((k) => totalPassages(e.reps[k]))).length;
  return {
    workoutId,
    seances: seances.length,
    avecReps,
    blocs: blocs.map((b) => ({
      numero: b.numero,
      titre: b.titre,
      exercices: b.exercices.map((x) => {
        const points = pointsDe(seances, x.sourceId);
        return { sourceId: x.sourceId, nom: x.nom, nameEn: x.nameEn, points, ecart: ecart(points) };
      }),
    })),
  };
}

/* La géométrie d'une courbe, dans un cadre `largeur` × `hauteur` en unités
   SVG, marges comprises. Abscisse : le rang de la séance, à pas égaux — la
   question est « séance après séance », pas le calendrier. Ordonnée : du
   plus bas au plus haut des totaux ; des totaux tous égaux, ou un point
   seul, se posent à mi-hauteur. Un point seul se pose au centre. */
export function geometrie(points, { largeur = 300, hauteur = 64, marge = 14 } = {}) {
  const n = points.length;
  if (!n) return [];
  const vals = points.map((p) => p.total);
  const min = Math.min(...vals), max = Math.max(...vals);
  const x = (i) => (n === 1 ? largeur / 2 : marge + (i * (largeur - 2 * marge)) / (n - 1));
  const y = (v) => (max === min ? hauteur / 2 : hauteur - marge - ((v - min) * (hauteur - 2 * marge)) / (max - min));
  return points.map((p, i) => ({ ...p, x: x(i), y: y(p.total) }));
}
