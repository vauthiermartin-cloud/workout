/* Les deux modes de séance. Classique est la génération du jour, telle
   qu'elle existe ; Athlean X sera un programme fixe à part, avec son propre
   chrono et sa propre promesse — le cap des 25 minutes ne vaut que pour
   Classique.

   Le mode n'est pas un réglage enregistré. Depuis F-25 (Martin,
   2026-12-04), l'app s'ouvre sur le mode de la dernière séance enregistrée
   (`modeAOuvrir`, `lib/semaine.js`) — elle rouvrait toujours sur Classique,
   ce qui faisait de l'usage quotidien d'Athlean X un changement à refaire
   chaque matin. `MODE_PAR_DEFAUT` ne sert plus qu'à un journal vide.
   Athlean X passe en premier dans le sélecteur : c'est le programme du
   moment. */
export const MODES = [
  { id: "athleanX", label: "ATHLEAN X" },
  { id: "classique", label: "CLASSIQUE" },
];

export const MODE_PAR_DEFAUT = "classique";
