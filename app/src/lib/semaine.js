/* La semaine vue par SUIVI et par l'accueil (F-25, Martin, 2026-12-04).
   ===================================================================

   Sept jours, lundi → dimanche : Athlean X se joue aussi le week-end, et la
   rangée de cinq cases du Classique (LUN → VEN) ne savait pas le montrer.
   Seules les rangées d'affichage passent à sept ; les onglets de séance du
   Classique restent à cinq, leur séance dépend du jour (ticket F-10).

   Chaque jour sait ce qui y a été fait, Classique et Athlean X séparément :
   vert pour l'un, rouge pour l'autre, moitié-moitié pour les deux. Les
   lettres sont françaises — L M M J V S D. */

import { fromIso, mondayOf, weekdayOf, pad } from "./dates.js";

export const JOURS_SEMAINE = [
  { key: 1, lettre: "L" }, { key: 2, lettre: "M" }, { key: 3, lettre: "M" }, { key: 4, lettre: "J" },
  { key: 5, lettre: "V" }, { key: 6, lettre: "S" }, { key: 7, lettre: "D" },
];

const dansSemaine = (iso, debut) => {
  const d = fromIso(iso);
  const fin = new Date(debut); fin.setDate(fin.getDate() + 7);
  return d >= debut && d < fin;
};

/* La semaine en cours, jour par jour, et le nombre de jours entraînés — un
   jour à deux séances compte pour un. */
export function semaineEnCours(log, athlean, today) {
  const debut = mondayOf(today);
  const classique = new Set((log || []).filter((e) => e && e.d && dansSemaine(e.d, debut)).map((e) => weekdayOf(fromIso(e.d))));
  const ax = new Set((athlean || []).filter((e) => e && e.date && dansSemaine(e.date, debut)).map((e) => weekdayOf(fromIso(e.date))));
  const jours = JOURS_SEMAINE.map((j) => ({ ...j, classique: classique.has(j.key), athlean: ax.has(j.key) }));
  return { jours, nbJours: jours.filter((j) => j.classique || j.athlean).length };
}

/* Les `n` dernières semaines, la courante en dernier : le nombre de séances
   de chaque mode, pour des barres empilées. Une séance, pas un jour : deux
   séances Athlean X le même jour en font deux. */
export function semainesPassees(log, athlean, today, n = 8) {
  const courante = mondayOf(today);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const debut = new Date(courante); debut.setDate(debut.getDate() - i * 7);
    out.push({
      label: `${pad(debut.getDate())}/${pad(debut.getMonth() + 1)}`,
      classique: (log || []).filter((e) => e && e.d && dansSemaine(e.d, debut)).length,
      athlean: (athlean || []).filter((e) => e && e.date && dansSemaine(e.date, debut)).length,
      current: i === 0,
    });
  }
  return out;
}

/* Le mode sur lequel l'app s'ouvre : celui de la dernière séance enregistrée
   (Martin, 2026-12-04, remplace « toujours Classique » de F-11). Athlean X
   tant qu'on fait Athlean X, Classique le jour où on y revient. À date
   égale, Athlean X : c'est le programme du moment. Rien au journal :
   `defaut`. */
export function modeAOuvrir(log, athlean, defaut = "classique") {
  const dernier = (l, k) => (l || []).reduce((m, e) => (e && e[k] && (!m || e[k] > m) ? e[k] : m), null);
  const c = dernier(log, "d"), a = dernier(athlean, "date");
  if (!c && !a) return defaut;
  return a && (!c || a >= c) ? "athleanX" : "classique";
}
