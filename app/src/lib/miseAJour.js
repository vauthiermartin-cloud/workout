/* La mise à jour de l'app installée.
   ==================================

   Sur l'écran d'accueil de l'iPhone, l'app ne se recharge presque jamais :
   elle revient du fond telle qu'on l'a laissée. Le navigateur ne cherche un
   nouveau service worker qu'au chargement d'une page, et quand il en trouve
   un, la page déjà ouverte garde l'ancien code. Une mise à jour poussée le
   soir pouvait donc attendre plusieurs ouvertures — constaté le 2026-12-04.

   D'où deux gestes :
   - à chaque retour au premier plan, demander au navigateur de vérifier ;
   - quand la nouvelle version a pris la main, recharger la page — mais
     jamais au milieu de quelque chose : une séance en cours (chrono ou
     reprise en attente), un bilan, une saisie de reps. Dans ce cas on attend
     que l'app soit au repos, au plus tard au prochain retour au premier plan.

   Le premier service worker d'un appareil prend aussi la main (`claim`) :
   ce n'est pas une mise à jour, la page est déjà la bonne. */

import { K_RUN, K_ATHLEAN_RUN } from "./store.js";

const etat = { occupe: false, pret: false, recharger: null, storage: null };

/* Rien en cours qui se perdrait au rechargement. Les deux clés de séance en
   cours sont relues du stockage : elles disent qu'une séance attend sa
   reprise, même quand l'écran affiché est l'accueil. */
export function peutRecharger(storage, occupe) {
  if (occupe) return false;
  try { return !storage.getItem(K_RUN) && !storage.getItem(K_ATHLEAN_RUN); } catch { return false; }
}

function tenter() {
  if (!etat.pret || !etat.recharger || !peutRecharger(etat.storage, etat.occupe)) return;
  etat.pret = false;
  etat.recharger();
}

/* L'app dit quand elle est occupée — chrono, bilan, saisie. Redevenue
   libre, une mise à jour qui attendait s'applique. */
export function signalerOccupe(occupe) {
  etat.occupe = !!occupe;
  tenter();
}

/* Branche la mise à jour. Les dépendances sont passées pour être testables :
   en vrai, `navigator.serviceWorker`, `document`, `localStorage` et
   `location.reload`. */
export function installerMiseAJour({ sw, doc, storage, recharger }) {
  etat.storage = storage;
  etat.recharger = recharger;
  etat.pret = false;
  let avaitUnControleur = !!sw.controller;
  let reg = null;

  sw.addEventListener("controllerchange", () => {
    if (!avaitUnControleur) { avaitUnControleur = true; return; }
    etat.pret = true;
    tenter();
  });

  doc.addEventListener("visibilitychange", () => {
    if (doc.visibilityState !== "visible") return;
    if (reg) reg.update().catch(() => {});
    tenter();
  });

  return sw.register("./sw.js", { updateViaCache: "none" })
    .then((r) => { reg = r; return r; })
    .catch(() => null);
}

/* Pour les tests : repartir d'un état neuf. */
export function _reinitialiser() {
  Object.assign(etat, { occupe: false, pret: false, recharger: null, storage: null });
}
