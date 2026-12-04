/* Le rendu des écrans.
   ==================

   Les autres tests tiennent les données et les calculs, jamais l'affichage :
   une séance sans plan de chrono est attrapée, un écran qui plante à l'ouverture
   ne l'était pas. Or l'écran de fin et sa relecture sont les seuls du parcours
   qui lisent une ligne de journal — donc les seuls dont une variante de séance
   peut faire dérailler le rendu, et le catalogue continue de grossir.

   Le rendu est statique, côté serveur : le projet n'a pas de `jsdom` et
   n'ouvre pas de navigateur en test. On ne peut donc pas taper dans un champ
   ni changer d'onglet ici. Ce qui se vérifie est ce qui se rend au premier
   coup d'oeil — et l'absence de ce qui ne doit pas s'y trouver. */

import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BilanEntete, BilanPatterns } from "../src/components/Bilan.jsx";
import { Perfs } from "../src/components/Perfs.jsx";
import { Revoir, SupprimerSeance } from "../src/components/Revoir.jsx";
import { Timer } from "../src/components/Timer.jsx";
import { Coche } from "../src/components/Coche.jsx";
import { ChoixMode, EntreeAthlean, RepriseAthlean, EtirementsAthlean, SaisieReps, CompoAthlean, SuiteAthlean } from "../src/components/Mode.jsx";
import { passagesDe } from "../src/lib/repsAthlean.js";
import { C } from "../src/lib/theme.js";
import { etapesAthlean, etirementSuggere, etapesEtirement } from "../src/data/seancesAthlean.js";
import { ChronoAthlean } from "../src/components/ChronoAthlean.jsx";
import { ProgressionAthlean, CourbeReps } from "../src/components/ProgressionAthlean.jsx";
import { records } from "../src/lib/progressionAthlean.js";
import { RangeeSemaine, BarresSemaines } from "../src/components/Semaine.jsx";
import { semaineEnCours, semainesPassees } from "../src/lib/semaine.js";
import { entreeAthlean } from "../src/lib/journalAthlean.js";
import { deroule, demarrer, avancer, mettreEnPause } from "../src/lib/athlean.js";
import { MODES, MODE_PAR_DEFAUT } from "../src/data/modes.js";
import { Zones, ZonesEffet } from "../src/components/Zones.jsx";
import { Qualite } from "../src/components/Qualite.jsx";
import { substitutionsPour, patternsPerdus } from "../src/lib/substitution.js";
import { CORRECTIF } from "../src/data/correctif.js";
import { newRun } from "../src/lib/chrono.js";
import { WORKOUTS } from "../src/data/workouts.js";
import { ZONES } from "../src/data/douleurs.js";
import { TIMERS } from "../src/data/timers.js";
import { PATTERNS, patternsOfWorkout } from "../src/data/patterns.js";
import { attenduDe, perfsOf } from "../src/lib/perfs.js";
import { labelOf } from "../src/data/exercises.js";
import { volumeOf } from "../src/lib/volume.js";

/* Les entités sont défaites avant comparaison. Sans ça « C'EST BON » ne se
   trouve pas dans un balisage qui l'écrit `C&#x27;EST BON` — et pire, les
   vérifications de ce qui doit être *absent* passeraient sans rien vérifier. */
const html = (el) => renderToStaticMarkup(el)
  .replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const CATALOGUE = Object.values(WORKOUTS).flat().filter((w) => TIMERS[w.name]);
const ligne = (wod, extra) => ({
  d:"2026-09-04", day:5, w:wod.name, lvl:2, perfs:{}, valide:true, s:45,
  arrete:false, dur:1500, ...extra,
});

const relecture = (wod, extra, props) => html(
  <Revoir wod={wod} finisher={null} stretch={null} level={2} entry={ligne(wod, extra)}
    accent="#c8ff00" vol={volumeOf(wod.name, 2)} volFin={null}
    streak={3} weekCount={4} pats={patternsOfWorkout(wod)} manque={PATTERNS.slice(0, 2)}
    reduced onValider={() => {}} onRetour={() => {}} {...props} />
);

describe("le bilan partagé", () => {
  const entete = (props) => html(
    <BilanEntete stage="workout" wod={{ name:"EMOM 21" }} finisher={null} stretch={null}
      vol={{ total:100 }} volFin={null} reel={null} fait={false}
      streak={1} weekCount={3} {...props} />
  );

  it("le total dit ce qu'il est : prescrit, par tour, ou fait", () => {
    expect(entete()).toContain("RÉPÉTITIONS");
    expect(entete({ vol:{ total:100, amrap:true } })).toContain("REPS PAR TOUR");
    expect(entete({ reel:{ total:150, complet:true }, fait:true })).toContain("RÉPÉTITIONS FAITES");
  });

  it("le singulier de la série tient", () => {
    expect(entete({ streak:1 })).toContain("JOUR D'AFFILÉE");
    expect(entete({ streak:2 })).toContain("JOURS D'AFFILÉE");
  });

  /* Ce fichier existe surtout pour cette ligne. L'écran de fin porte le
     ressenti et les propositions, sa relecture ne doit rien porter de tout
     ça : ces morceaux-là sont communs aux deux, ils doivent rester muets. */
  it("les morceaux communs ne portent ni CTA ni ressenti", () => {
    const commun = entete() + html(<BilanPatterns pats={["squat"]} manque={[]} />);
    ["LANCER", "AJOUTER", "DÉMARRER", "C'ÉTAIT COMMENT", "FERMER", "<button"]
      .forEach((interdit) => expect(commun).not.toContain(interdit));
  });
});

describe("la relecture d'une séance faite", () => {
  it("se rend pour chaque séance du catalogue", () => {
    CATALOGUE.forEach((wod) => {
      const vu = relecture(wod);
      expect(vu).toContain("MES CHIFFRES");
      expect(vu).toContain("LA SÉANCE");
    });
  });

  it("s'ouvre sur les chiffres du jour, pas sur le bilan", () => {
    const vu = relecture(CATALOGUE[0]);
    expect(vu).toContain("CE QUE TU AS FAIT");
    expect(vu).not.toContain("C'EST FAIT");
  });

  /* Le chrono est mesuré et non saisi : il vient de la ligne, et une ligne
     antérieure au champ n'a rien à afficher plutôt qu'un zéro. */
  it("affiche le chrono mesuré, et se tait quand il manque", () => {
    expect(relecture(CATALOGUE[0])).toContain("25:00");
    expect(relecture(CATALOGUE[0], { dur:754 })).toContain("12:34");
    expect(relecture(CATALOGUE[0], { dur:undefined })).toContain("CHRONO EFFECTUÉ");
  });

  it("ne propose pas de rejouer la séance", () => {
    CATALOGUE.forEach((wod) => {
      const vu = relecture(wod);
      expect(vu).not.toContain("DÉMARRER");
      expect(vu).not.toContain("LANCER LE CHRONO");
    });
  });
});

/* La suppression ne se teste qu'ici, en pièce détachée : elle vit sous l'onglet
   de la séance, et le rendu statique n'atteint que l'onglet d'arrivée. */
describe("la suppression d'une séance", () => {
  it("ne s'offre que si l'écran sait supprimer", () => {
    expect(html(<SupprimerSeance onSupprimer={null} />)).toBe("");
    expect(html(<SupprimerSeance onSupprimer={() => {}} />)).toContain("SUPPRIMER CETTE SÉANCE");
  });

  /* Un écran qui s'ouvrirait déjà armé ferait de la confirmation un décor. */
  it("s'ouvre désarmée : rien n'efface au premier appui", () => {
    const vu = html(<SupprimerSeance onSupprimer={() => {}} />);
    expect(vu).not.toContain("EFFACER");
    expect(vu).not.toContain("Sans retour");
  });

  it("l'arrivée de la relecture ne porte aucun geste destructeur", () => {
    const vu = relecture(CATALOGUE[0], null, { onSupprimer: () => {} });
    expect(vu).toContain("CE QUE TU AS FAIT");
    ["SUPPRIMER", "EFFACER"].forEach((m) => expect(vu).not.toContain(m));
  });
});

describe("le total du jour", () => {
  /* Le chiffre de la carte, et pas n'importe quel tiret du balisage : les
     champs de saisie portent eux aussi « — » en placeholder, et chercher le
     tiret dans la page entière ne vérifiait rien. */
  const totalAffiche = (vu) => {
    const m = vu.match(/>([^<>]*)<\/div><div[^>]*>RÉPÉTITIONS FAITES</);
    return m ? m[1] : null;
  };
  const champs = (w) => perfsOf(w.name, 2);
  const aTours = CATALOGUE.find((w) => champs(w).some((c) => c.kind === "tours"));
  const simple = CATALOGUE.find((w) => champs(w).every((c) => c.kind === "ex"));

  /* Un format à tours ouverts ne connaît pas son total avant qu'on dise ses
     tours. Additionner ce qui est connu donnerait un total plus faux que pas
     de total du tout. */
  it("se tait tant qu'un tour n'est pas dit", () => {
    expect(aTours).toBeDefined();
    expect(totalAffiche(relecture(aTours))).toBe("—");
  });

  it("parle dès que le tour est dit", () => {
    const tours = champs(aTours).find((c) => c.kind === "tours");
    const vu = relecture(aTours, { perfs: { [tours.k]: 5 } });
    expect(totalAffiche(vu)).toMatch(/^[0-9]+$/);
  });

  it("vaut le prescrit quand aucun champ n'a été corrigé", () => {
    expect(simple).toBeDefined();
    expect(totalAffiche(relecture(simple))).toBe(String(volumeOf(simple.name, 2).total));
  });

  it("suit la correction d'un exercice", () => {
    const ex = champs(simple).find((c) => c.kind === "ex" && c.unit === "reps");
    const vu = relecture(simple, { perfs: { [ex.k]: ex.prescrit + 7 } });
    expect(totalAffiche(vu)).toBe(String(volumeOf(simple.name, 2).total + 7));
  });
});

/* Le sujet de ces trois-là : un AMRAP ne se relit pas qu'en tours. Le bilan
   n'en montrait que le nombre de tours, et un tour entamé puis lâché n'avait
   nulle part où se dire. */
describe("les lignes d'un bloc à tours ouverts", () => {
  const wod = CATALOGUE.find((w) => perfsOf(w.name, 2).some((c) => c.kind === "tours"));
  const champs = perfsOf(wod.name, 2);
  const tours = champs.find((c) => c.kind === "tours");
  const ligne = champs.find((c) => c.de);

  it("nomme chaque exercice du bloc, et se tait sur son total", () => {
    const vu = relecture(wod);
    champs.filter((c) => c.de).forEach((c) => expect(vu).toContain(labelOf(c.ex)));
    expect(vu).toContain("PAR TOUR");
    expect(vu).not.toContain("ATTENDU");
  });

  it("chiffre les lignes dès que les tours sont dits", () => {
    const attendu = attenduDe(ligne, 5);
    const vu = relecture(wod, { perfs: { [tours.k]: 5 } });
    expect(vu).toContain(`ATTENDU ${attendu}`);
    expect(vu).toContain(`value="${attendu}"`);
  });

  it("garde la ligne corrigée plutôt que de la redéduire", () => {
    const vu = relecture(wod, { perfs: { [tours.k]: 5, [ligne.k]: 3 } });
    expect(vu).toContain('value="3"');
    expect(vu).toContain(`ATTENDU ${attenduDe(ligne, 5)}`);
  });
});

describe("la saisie en plein écran", () => {
  it("garde sa sortie vers le bilan de fin", () => {
    const vu = html(
      <Perfs name={CATALOGUE[0].name} level={1} entry={null} accent="#c8ff00"
        onValider={() => {}} onRetour={() => {}} />
    );
    expect(vu).toContain("CE QUE TU AS FAIT");
    expect(vu).toContain("RETOUR AU BILAN");
    expect(vu).toContain("C'EST BON");
  });
});

/* Le chrono du bloc pubalgie. Il ne se relit nulle part ailleurs : c'est le
   seul écran où la prescription se lit telle qu'on la fait, série par série. */
describe("le chrono du bloc pubalgie", () => {
  const chrono = (plan) => html(
    <Timer initial={newRun({ plan, segment:"workout" })} level={1}
      onPersist={() => {}} onDone={() => {}} />
  );

  it("nomme la série en cours et le côté, jamais la minute", () => {
    const out = chrono([...CORRECTIF, ...TIMERS["EMOM 21"]]);
    expect(out).toContain("PUBALGIE");
    expect(out).toContain("SÉRIE 1 / 4");
    expect(out).toContain("Jambe droite");
    expect(out).not.toContain("MIN 1 / 4");
  });

  it("la seconde phase compte les deux minutes de dead bug", () => {
    const out = chrono([CORRECTIF[1], ...TIMERS["EMOM 21"]]);
    expect(out).toContain("MIN 1 / 2");
    expect(out).toContain("dead bugs");
    expect(out).toContain("1:00");
  });

  /* L'EMOM garde son compte en minutes : le libellé suit la durée de
     l'intervalle, il n'a pas été remplacé partout. */
  it("un EMOM continue de compter en minutes", () => {
    expect(chrono(TIMERS["EMOM 21"])).toContain("MIN 1 / 21");
  });
});

/* Les deux cases d'avant-lancement : l'échauffement et le correctif se
   décident du même geste, au même endroit, et se cochent pareil. */
describe("les cases d'avant-lancement", () => {
  it("dit ce qu'elle coche, et si elle est cochée", () => {
    const coche = html(<Coche on titre="Isométrie" detail="3 min avant la séance" onToggle={() => {}} />);
    expect(coche).toContain("Isométrie");
    expect(coche).toContain("3 min avant la séance");
    expect(coche).toContain("✓");
    expect(html(<Coche on={false} titre="Isométrie" detail="x" onToggle={() => {}} />)).not.toContain("✓");
  });
});

/* Le choix des zones sensibles, et surtout ce qu'il annonce. Une séance qui
   change trois mouvements sans le dire serait prise pour un bug. */
describe("les zones sensibles", () => {
  it("montre les quatre zones, et marque celles qui valent toujours", () => {
    const out = html(<Zones actives={["genoux"]} verrouillees={["pubalgie"]} onToggle={() => {}} />);
    ZONES.forEach((z) => expect(out).toContain(z.label));
    expect(out).toContain("TOUJOURS");
  });

  it("dit combien d'exercices changent dans la séance", () => {
    const zones = ["pubalgie"];
    const effet = html(<ZonesEffet zones={zones} subs={substitutionsPour(zones)} perdus={[]} />);
    expect(effet).toContain("exercices remplacés, à volume égal");
    expect(effet).toContain(ZONES.find((z) => z.id === "pubalgie").detail);
  });

  /* Le cas qui a motivé la mécanique : le genou rend le squat inatteignable,
     et l'écran le dit avant de lancer plutôt que de laisser une case vide
     apparaître dans la grille sans explication. */
  it("annonce le schéma moteur qui devient inatteignable", () => {
    const zones = ["genoux"];
    const perdus = patternsPerdus(WORKOUTS, zones, patternsOfWorkout);
    const effet = html(<ZonesEffet zones={zones} subs={substitutionsPour(zones)} perdus={perdus} />);
    expect(effet).toContain("squat");
    expect(effet).toContain("n'est pas atteignable");
  });

  it("se tait quand aucune zone n'est déclarée", () => {
    expect(html(<ZonesEffet zones={[]} subs={{}} perdus={[]} />)).toBe("");
  });
});

/* La note de qualité. Elle partage sa forme avec le ressenti — trois boutons,
   un tap — et c'est la question posée qui doit les séparer. */
describe("la note de qualité", () => {
  const bloc = (props) => html(<Qualite onChoix={() => {}} onNote={() => {}} {...props} />);

  it("demande ce que valait la séance, pas ce qu'on a ressenti", () => {
    const out = bloc({});
    expect(out).toContain("ELLE VALAIT QUOI ?");
    expect(out).not.toContain("C'ÉTAIT COMMENT ?");
    ["ON LA GARDE", "RIEN À DIRE", "ÇA NE VA PAS"].forEach((l) => expect(out).toContain(l));
  });

  it("n'ouvre le champ de texte que sur un signalement", () => {
    expect(bloc({ valeur:"garder" })).not.toContain("<textarea");
    expect(bloc({ valeur:"probleme" })).toContain("<textarea");
  });

  it("répond au choix", () => {
    expect(bloc({ valeur:"garder" })).toContain("Gardée.");
    expect(bloc({})).not.toContain("Gardée.");
  });

  it("réaffiche la note déjà écrite", () => {
    expect(bloc({ valeur:"probleme", note:"volume aberrant au bloc 3" }))
      .toContain("volume aberrant au bloc 3");
  });
});

/* Le sélecteur de mode, Classique / Athlean X. */
describe("le choix du mode", () => {
  /* F-25 : Athlean X en premier ; un journal vide s'ouvre sur Classique,
     sinon c'est le mode de la dernière séance (`modeAOuvrir`). */
  it("Athlean X en premier, Classique pour un journal vide", () => {
    expect(MODE_PAR_DEFAUT).toBe("classique");
    expect(MODES.map((m) => m.id)).toEqual(["athleanX", "classique"]);
  });

  it("montre les deux modes, et marque celui qui est choisi", () => {
    const choix = html(<ChoixMode mode="classique" onChoix={() => {}} />);
    expect(choix).toContain("CLASSIQUE");
    expect(choix).toContain("ATHLEAN X");
    expect(choix.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(choix.indexOf("ATHLEAN X")).toBeLessThan(choix.indexOf("CLASSIQUE"));
    expect(choix.indexOf('aria-pressed="true"')).toBeGreaterThan(choix.indexOf("ATHLEAN X"));
    const autre = html(<ChoixMode mode="athleanX" onChoix={() => {}} />);
    expect(autre.indexOf('aria-pressed="true"')).toBeLessThan(autre.indexOf("ATHLEAN X"));
  });
});

/* L'entrée d'Athlean X (F-14). Le workout ne se choisit qu'à la première
   séance. Depuis F-22, aucun mode avant de lancer : la suite se choisit au
   bout du tour 1. */
describe("l'entrée d'Athlean X", () => {
  const props = { propose: null, dernier: null, workout: null, onWorkout: () => {}, onLancer: () => {}, enregistree: null };
  const presses = (h) => (h.match(/aria-pressed="true"/g) || []).length;

  it("première séance : le choix A / B, rien de choisi, rien à lancer", () => {
    const h = html(<EntreeAthlean {...props} />);
    expect(h).toContain("PREMIÈRE SÉANCE");
    expect(h).toContain("WORKOUT A</button>");
    expect(h).toContain("WORKOUT B</button>");
    expect(presses(h)).toBe(0);
    expect(h).toContain("CHOISIS UN WORKOUT");
    expect(h).not.toContain("LANCER");
  });

  it("ensuite : le workout s'impose, sans écran de choix", () => {
    const h = html(<EntreeAthlean {...props} propose="B" dernier="A" />);
    expect(h).toContain("WORKOUT B");
    expect(h).toContain("DERNIÈRE SÉANCE : A");
    expect(h).not.toContain("WORKOUT A</button>");
    expect(h).not.toContain("WORKOUT B</button>");
    expect(h).not.toContain("PREMIÈRE SÉANCE");
  });

  it("aucun mode à choisir : le workout connu, on lance le tour 1", () => {
    const h = html(<EntreeAthlean {...props} propose="A" dernier="B" />);
    expect(h).not.toContain("CHOISIS UN MODE");
    expect(h).not.toContain(">DEFINE<");
    expect(h).toContain("LANCER LE TOUR 1 · 17:20");
    expect(h).toContain("tu choisis la suite");
    expect(presses(h)).toBe(0);
    const premiere = html(<EntreeAthlean {...props} workout="B" />);
    expect(premiere).toContain("LANCER LE TOUR 1 · 17:20");
    expect(presses(premiere)).toBe(1);
  });

  it("une séance laissée en cours empêche d'en lancer une autre", () => {
    const h = html(<EntreeAthlean {...props} propose="A" dernier="B" enCours />);
    expect(h).toContain("UNE SÉANCE EST EN COURS");
    expect(h).not.toContain("LANCER");
    expect(h).toContain("disabled");
  });

  it("dit ce qui vient d'être enregistré", () => {
    const h = html(<EntreeAthlean {...props} propose="B" dernier="A"
      enregistree={{ workoutId: "A", mode: "BUILD" }} />);
    expect(h).toContain("Séance enregistrée : workout A · BUILD.");
    expect(html(<EntreeAthlean {...props} propose="B" dernier="A" enregistree={{ workoutId: "A", mode: "UN_TOUR" }} />))
      .toContain("workout A · UN TOUR.");
  });
});

/* F-22 : la suite, au bout du tour 1. */
describe("le choix de la suite d'Athlean X", () => {
  it("quatre suites avec ce qu'elles ajoutent, et STOP", () => {
    const h = html(<SuiteAthlean workoutId="A" onChoix={() => {}} />);
    expect(h).toContain("TOUR 1 FAIT · WORKOUT A");
    ["TOUR COMPLET", "BUILD", "DEFINE", "FAST TRACK", "STOP"].forEach((t) => expect(h).toContain(t));
    // transition comprise : 16 → +17:20, 8 → +8:40, 5 → +5:25
    expect(h).toContain("+17:20");
    expect(h.match(/\+8:40/g)).toHaveLength(2);
    expect(h).toContain("+5:25");
    expect(h).toContain("16 exercices");
    expect(h).toContain("5 exercices");
  });

  it("le fast track nomme ses cinq exercices", () => {
    const b = html(<SuiteAthlean workoutId="B" onChoix={() => {}} />);
    expect(b).toContain("hip thrusts · pompes pieds surélevés · step up haut · chin-ups · halo abdos");
  });
});

/* Le chrono Athlean X, rendu seul : rien ne l'ouvre encore dans l'app. */
describe("le chrono Athlean X", () => {
  const etapes = deroule(["Box squat alterné", "Pompes en V", "Squat sauté"]);
  /* Le rendu lit `performance.now()` : le run est lancé sur la même horloge. */
  const lance = (ms) => avancer(demarrer(etapes, performance.now() - ms), performance.now()).run;

  it("s'ouvre sur DÉMARRER, le premier exercice et la durée totale", () => {
    const avant = html(<ChronoAthlean etapes={etapes} />);
    expect(avant).toContain("DÉMARRER");
    expect(avant).toContain("BOX SQUAT ALTERNÉ");
    expect(avant).toContain("3:15");
    expect(avant).not.toContain("PAUSE");
  });

  it("pendant l'exercice : son nom, le temps, ENSUITE et les trois gestes", () => {
    const pendant = html(<ChronoAthlean etapes={etapes} initial={lance(20000)} />);
    expect(pendant).toContain("BOX SQUAT ALTERNÉ");
    expect(pendant).toContain("ENSUITE : POMPES EN V");
    ["RECOMMENCER", "PAUSE", "PASSER"].forEach((b) => expect(pendant).toContain(b));
    /* Le son est activé à l'ouverture, toujours : le réglage n'est pas retenu. */
    expect(pendant).toContain("SON ACTIVÉ");
    expect(pendant).not.toContain("SON COUPÉ");
    expect(pendant).not.toContain("DÉMARRER");
  });

  it("en pause, le bouton dit REPRENDRE", () => {
    const run = mettreEnPause(lance(20000), performance.now());
    const pause = html(<ChronoAthlean etapes={etapes} initial={run} />);
    expect(pause).toContain("REPRENDRE");
    expect(pause).toContain("EN PAUSE");
  });
});

/* La séance Athlean X retrouvée au démarrage. */
describe("la reprise d'Athlean X", () => {
  const rec = { workoutId: "B", mode: "DEFINE", d: "2026-10-26", startedAt: 0, idx: 0, restant: 3000 };
  const rendre = (kind, r = rec) => html(<RepriseAthlean pending={{ kind, rec: r }}
    onReprendre={() => {}} onEnregistrer={() => {}} onAbandonner={() => {}} />);

  it("sous quatre heures : reprendre, en pause, là où elle a été laissée", () => {
    const h = rendre("resume");
    expect(h).toContain("SÉANCE ATHLEAN X EN COURS");
    expect(h).toContain("WORKOUT B · DEFINE");
    expect(h).toContain("Tu allais attaquer l'exercice 1 sur 24.");
    expect(h).toContain("REPRENDRE");
    expect(h).toContain("ABANDONNER");
    expect(h).not.toContain("ENREGISTRER");
  });

  it("dit l'exercice en cours, sans compter les transitions", () => {
    // étapes : départ, ex 1, transition, ex 2, transition, ex 3…
    expect(rendre("resume", { ...rec, idx: 5 })).toContain("exercice 3 sur 24.");
    expect(rendre("resume", { ...rec, idx: 4 })).toContain("attaquer l'exercice 3 sur 24.");
  });

  it("au-delà : enregistrer telle quelle ou abandonner", () => {
    const h = rendre("stale");
    expect(h).toContain("SÉANCE ATHLEAN X NON TERMINÉE");
    expect(h).toContain("Laissée en cours le 26/10.");
    expect(h).toContain("ENREGISTRER");
    expect(h).not.toContain("REPRENDRE");
  });
});

/* L'univers d'Athlean X : le rouge, là où le Classique a le vert. Les
   couleurs sortent du rendu en rgb() ou en hexadécimal selon React ; on
   cherche les deux. */
describe("l'univers rouge d'Athlean X", () => {
  const rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
  const porte = (h, hex) => h.includes(hex) || h.includes(rgb(hex));
  const props = { propose: "B", dernier: "A", workout: null, onWorkout: () => {}, modeSeance: "BUILD",
    onModeSeance: () => {}, onLancer: () => {}, enregistree: null };

  it("le sélecteur : vert pour le Classique, rouge pour Athlean X", () => {
    const cl = html(<ChoixMode mode="classique" onChoix={() => {}} />);
    expect(porte(cl, C.lime)).toBe(true);
    expect(porte(cl, C.rouge)).toBe(false);
    const ax = html(<ChoixMode mode="athleanX" onChoix={() => {}} />);
    expect(porte(ax, C.rouge)).toBe(true);
    expect(porte(ax, C.lime)).toBe(false);
  });

  it("l'entrée, la reprise et le chrono sont rouges, sans un vert", () => {
    const rec = { workoutId: "A", mode: "BUILD", d: "2026-10-26", startedAt: 0, idx: 3, restant: 1000 };
    [
      html(<EntreeAthlean {...props} />),
      html(<RepriseAthlean pending={{ kind: "resume", rec }} onReprendre={() => {}} onEnregistrer={() => {}} onAbandonner={() => {}} />),
      html(<ChronoAthlean etapes={etapesAthlean("A", "BUILD")} />),
    ].forEach((h) => {
      expect(porte(h, C.rouge)).toBe(true);
      expect(porte(h, C.lime)).toBe(false);
    });
  });

  it("le rouge n'est pas l'orange des alertes", () => {
    expect(C.rouge).not.toBe(C.ember);
  });
});

describe("échauffement et étirements d'Athlean X", () => {
  const props = { propose: "B", dernier: "A", workout: null, onWorkout: () => {}, onLancer: () => {}, enregistree: null };

  it("la case Échauffement, cochée par défaut, et la durée annoncée sans elle", () => {
    const h = html(<EntreeAthlean {...props} />);
    expect(h).toContain("Échauffement");
    expect(h).toContain("✓");
    expect(h).toContain("LANCER LE TOUR 1 · 17:20");
    expect(html(<EntreeAthlean {...props} echauffement={false} />)).not.toContain("✓");
  });

  it("le chrono annonce l'échauffement d'abord, et la durée de la séance", () => {
    const h = html(<ChronoAthlean etapes={etapesAthlean("A", "BUILD", { echauffement: true })} />);
    expect(h).toContain("ÉCHAUFFEMENT");
    expect(h).toContain("ATHLEAN X · 26:00");
  });

  it("pendant l'échauffement : sa liste, et le premier exercice qui suit", () => {
    const etapes = etapesAthlean("A", "BUILD", { echauffement: true });
    const h = html(<ChronoAthlean etapes={etapes} initial={demarrer(etapes, 0)} />);
    expect(h).toContain("Squats latéraux");
    expect(h).toContain("ENSUITE : BOX SQUAT ALTERNÉ");
  });

  it("pendant un exercice : pas de liste, le nom seul", () => {
    const etapes = etapesAthlean("A", "BUILD", { echauffement: true });
    const run = avancer(demarrer(etapes, 0), 306_000).run;
    const h = html(<ChronoAthlean etapes={etapes} initial={run} />);
    expect(h).toContain("BOX SQUAT ALTERNÉ");
    expect(h).not.toContain("Squats latéraux");
  });

  it("après la séance : le bouton, puis la séquence suggérée, puis ce qui a été fait", () => {
    const rien = () => {};
    expect(html(<EtirementsAthlean faits={null} propose={null} onProposer={rien} onAutre={rien} onLancer={rien} />))
      .toContain("ÉTIREMENTS · 5 MIN");
    const p = html(<EtirementsAthlean faits={null} propose={etirementSuggere()} onProposer={rien} onAutre={rien} onLancer={rien} />);
    expect(p).toContain("ENCHAÎNEMENT COMPLET");
    expect(p).toContain("LANCER");
    expect(p).toContain("AUTRE");
    expect(html(<EtirementsAthlean faits="Hanches" propose={null} onProposer={rien} onAutre={rien} onLancer={rien} />))
      .toContain("✓ ÉTIREMENTS · HANCHES");
  });

  it("la confirmation porte les étirements sous elle", () => {
    const h = html(<EntreeAthlean {...props} enregistree={{ workoutId: "A", mode: "BUILD" }}>
      <EtirementsAthlean faits={null} propose={null} onProposer={() => {}} onAutre={() => {}} onLancer={() => {}} />
    </EntreeAthlean>);
    expect(h.indexOf("Séance enregistrée")).toBeLessThan(h.indexOf("ÉTIREMENTS · 5 MIN"));
  });

  it("la reprise sait dire qu'on était dans l'échauffement", () => {
    const rec = { workoutId: "A", mode: "BUILD", d: "2026-10-26", startedAt: 0, idx: 0, restant: 1000, echauffement: true };
    expect(html(<RepriseAthlean pending={{ kind: "resume", rec }} onReprendre={() => {}} onEnregistrer={() => {}} onAbandonner={() => {}} />))
      .toContain("Tu étais dans l'échauffement.");
  });
});

/* Le récap des reps (F-15), rangé par bloc avec une colonne par tour. */
describe("la saisie des reps d'Athlean X", () => {
  const rendre = (mode = "BUILD", valeurs = []) => html(<SaisieReps seance={{ workoutId: "A", mode }} valeurs={valeurs}
    onChange={() => {}} onValider={() => {}} />);

  it("un champ par passage, rangé sous son bloc, champs vides", () => {
    const h = rendre();
    expect(h.match(/<input/g)).toHaveLength(24);
    expect(h).not.toMatch(/value="[^"]/);
    ["SQUAT", "POUSSÉE", "POSTÉRIEURE", "TIRAGE", "ABDOS", "CORRECTIF"].forEach((t) => expect(h).toContain(t));
    expect(h).toContain("WORKOUT A · BUILD");
  });

  it("chaque bloc distingue tour 1 et tour 2 ; le correctif est au tour 1", () => {
    const h = rendre();
    expect(h.match(/>TOUR 1</g)).toHaveLength(6);
    expect(h.match(/>TOUR 2</g)).toHaveLength(5);
    expect(h).not.toContain(">FIN<");
    expect(h).toContain('aria-label="box squat alterné, tour 1"');
    expect(h).toContain('aria-label="box squat alterné, tour 2"');
    // jump squats n'est pas rejoué en BUILD : sa colonne TOUR 2 est vide
    expect(h).toContain('aria-label="jump squats, tour 1"');
    expect(h).not.toContain('aria-label="jump squats, tour 2"');
  });

  it("en NORMAL, tout a ses deux tours, correctif compris", () => {
    const h = rendre("NORMAL");
    expect(h.match(/<input/g)).toHaveLength(32);
    expect(h.match(/>TOUR 2</g)).toHaveLength(6);
    expect(h).not.toContain(">FIN<");
  });

  it("un tour : un champ par exercice, aucun tour 2", () => {
    const h = rendre("UN_TOUR");
    expect(h.match(/<input/g)).toHaveLength(16);
    expect(h).not.toContain(">TOUR 2<");
    expect(h).toContain("WORKOUT A · UN TOUR");
  });

  it("montre ce qui a été tapé, et s'enregistre toujours", () => {
    const h = rendre("BUILD", ["14"]);
    expect(h).toContain('value="14"');
    expect(h).toContain("ENREGISTRER");
    expect(h).not.toContain("disabled");
  });
});

/* La fiche d'une séance Athlean X, avant de lancer. */
describe("la fiche d'Athlean X", () => {
  it("six blocs numérotés, seize exercices, le nom du spec en seconde ligne", () => {
    const h = html(<CompoAthlean workoutId="A" mode={null} />);
    ["1 · SQUAT", "2 · POUSSÉE", "3 · POSTÉRIEURE", "4 · TIRAGE", "5 · ABDOS", "6 · CORRECTIF"]
      .forEach((t) => expect(h).toContain(t));
    expect(h).toContain("box squat alterné");
    expect(h).toContain("Alternating Single Leg Box Squats");
    expect(h).toContain("tu choisis la suite");
    expect(h).not.toContain("×");
  });

  it("le B a ses propres blocs", () => {
    const h = html(<CompoAthlean workoutId="B" mode={null} />);
    expect(h).toContain("1 · POSTÉRIEURE");
    expect(h).toContain("3 · FENTE");
  });

  it("avec un mode : ce qui est joué deux fois, ce qui ne l'est qu'une", () => {
    const h = html(<CompoAthlean workoutId="A" mode="BUILD" />);
    expect(h).toContain("huit exercices, axe force");
    expect(h.match(/×2/g)).toHaveLength(8);
    expect(h.match(/×1/g)).toHaveLength(8);
    expect(html(<CompoAthlean workoutId="A" mode="NORMAL" />).match(/×2/g)).toHaveLength(16);
  });

  it("l'entrée la montre dès que le workout est connu, pas avant", () => {
    const props = { dernier: null, workout: null, onWorkout: () => {}, onLancer: () => {}, enregistree: null };
    expect(html(<EntreeAthlean {...props} propose={null} />)).not.toContain("LA SÉANCE");
    expect(html(<EntreeAthlean {...props} propose={null} workout="B" />)).toContain("LA SÉANCE");
    expect(html(<EntreeAthlean {...props} propose="A" dernier="B" />)).toContain("LA SÉANCE");
  });
});

/* La jauge du chrono Athlean X, comme en Classique. */
describe("la jauge d'Athlean X", () => {
  const etapes = etapesAthlean("A", "BUILD", { echauffement: true });

  it("pendant la séance : le tour, l'exercice sur le total, le pourcentage, un segment par tour", () => {
    // échauffement, pré-départ, 30 s du premier exercice ; en pause, pour que l'horloge du rendu n'y touche pas
    const t = 300_000 + 5_000 + 30_000;
    const run = mettreEnPause(avancer(demarrer(etapes, 0), t).run, t);
    const h = html(<ChronoAthlean etapes={etapes} initial={run} />);
    expect(h).toContain("TOUR 1 — CORPS ENTIER · 01 / 24");
    expect(h).toContain("2 %");
    /* Depuis F-22, deux tours : le correctif est dans le premier. */
    expect(h.match(/flex-grow:/g)).toHaveLength(2);
  });

  /* F-21 : le temps total, gelé en pause pour que l'horloge du rendu n'y touche pas. */
  it("affiche le temps total depuis DÉMARRER, échauffement compris", () => {
    const t = 300_000 + 5_000 + 30_000;
    const run = mettreEnPause(avancer(demarrer(etapes, 0), t).run, t);
    expect(html(<ChronoAthlean etapes={etapes} initial={run} />)).toContain("TOTAL 5:35");
  });

  it("pendant l'échauffement : hors séance, 0 %", () => {
    const h = html(<ChronoAthlean etapes={etapes} initial={demarrer(etapes, 0)} />);
    expect(h).toContain("HORS SÉANCE");
    expect(h).toContain("0 %");
  });

  it("des étirements seuls n'ont pas de jauge", () => {
    const e = etapesEtirement(etirementSuggere());
    const h = html(<ChronoAthlean etapes={e} initial={demarrer(e, 0)} />);
    expect(h).not.toContain("%");
    expect(h).not.toContain("TOTAL");
  });
});

/* La progression des reps d'Athlean X (F-23), section rouge de SUIVI : un
   graphique par exercice, le tour 1 en courbe, le tour 2 quand il a été
   fait, 0 = pas fait. Elle doit se lire avec un à trois points et des
   séances sans reps. */
describe("la progression des reps d'Athlean X", () => {
  const journal = [
    entreeAthlean("2026-11-20", "A", "BUILD", { "A-1.1": [14, 12] }),
    entreeAthlean("2026-11-24", "A", "UN_TOUR", {}),
    entreeAthlean("2026-11-26", "A", "BUILD", { "A-1.1": [15, 0] }),
    entreeAthlean("2026-12-01", "A", "NORMAL", { "A-1.1": [16, 15] }),
    entreeAthlean("2026-12-02", "B", "UN_TOUR", {}),
  ];

  it("s'ouvre sur le dernier workout joué, rangé par bloc comme la fiche, en rouge", () => {
    const h = html(<ProgressionAthlean entrees={journal} />);
    expect(h).toContain("ATHLEAN X · TES REPS");
    expect(h).toMatch(/aria-pressed="true"[^>]*>WORKOUT B/);
    expect(h).toContain("univers-athlean");
    expect(h).toContain(C.rouge);
    /* B n'a aucun rep : un message, pas seize graphiques vides. */
    expect(h).toContain("1 séance du workout B, aucune avec des reps notés");
    expect(h).not.toContain("<svg");
  });

  it("trace le tour 1 en courbe et le tour 2 seulement là où il a été fait", () => {
    const h = html(<ProgressionAthlean entrees={journal} initial="A" />);
    expect(h).toContain("4 séances du workout A, 3 avec des reps. La courbe suit le tour 1");
    expect(h).toContain("1 · SQUAT");
    expect(h).toContain("6 · CORRECTIF");
    expect(h).toContain("Tour 1 par séance : 14, 15, 16");
    expect(h.match(/data-tour="1"/g)).toHaveLength(3);
    /* Le tour 2 noté 0 le 26/11 n'a pas de point. */
    expect(h.match(/data-tour="2"/g)).toHaveLength(2);
    expect(h).toContain("+1");
    expect(h).toContain("20/11");
    expect(h).toContain("01/12");
    expect(h.match(/PAS ENCORE NOTÉ/g)).toHaveLength(15);
    expect(h.match(/<svg/g)).toHaveLength(1);
  });

  it("un seul point se lit : sa valeur, sa date, pas de ligne", () => {
    const h = html(<CourbeReps points={[{ date: "2026-12-04", mode: "FAST", tour1: 12, tour2: null }]} />);
    expect(h).toContain(">12</text>");
    expect(h).toContain("04/12");
    expect(h).not.toContain("<polyline");
    expect(h).not.toContain('data-tour="2"');
  });

  it("un journal sans séance du workout le dit", () => {
    expect(html(<ProgressionAthlean entrees={journal.slice(0, 1)} initial="B" />))
      .toContain("Aucune séance du workout B pour l'instant.");
  });
});

/* F-24 : le record du tour pendant l'exercice, et sur le temps mort qui
   l'annonce. Run gelé en pause pour que l'horloge du rendu n'y touche pas. */
describe("le record dans le chrono Athlean X", () => {
  const etapes = etapesAthlean("B", "NORMAL");
  const recs = records([entreeAthlean("2026-12-03", "B", "BUILD", { "B-5.2": [40, 45], "B-1.1": [20, 0] })]);
  const a = (i, dans = 1000) => {
    const t = etapes.slice(0, i).reduce((s, e) => s + e.sec * 1000, 0) + dans;
    return mettreEnPause(avancer(demarrer(etapes, 0), t).run, t);
  };
  const rang = (sourceId, phase) => etapes.findIndex((e) => e.sourceId === sourceId && e.phase === phase);
  const rendu = (i) => html(<ChronoAthlean etapes={etapes} initial={a(i)} records={recs} />);

  it("au tour 1 le record du tour 1, au tour 2 celui du tour 2", () => {
    expect(rendu(rang("B-5.2", "round1"))).toMatch(/RECORD <span[^>]*>40<\/span>/);
    expect(rendu(rang("B-5.2", "round2"))).toMatch(/RECORD <span[^>]*>45<\/span>/);
  });
  it("la transition annonce le record de l'exercice qui vient", () => {
    const i = rang("B-5.2", "round1") - 1;
    expect(etapes[i].t).toBe("transition");
    expect(rendu(i)).toMatch(/RECORD <span[^>]*>40<\/span>/);
  });
  it("rien sans record : jamais noté, tour 2 noté 0, ou pas de journal", () => {
    expect(rendu(rang("B-1.2", "round1"))).not.toContain("RECORD");
    expect(rendu(rang("B-1.1", "round2"))).not.toContain("RECORD");
    expect(html(<ChronoAthlean etapes={etapes} initial={a(rang("B-5.2", "round1"))} />)).not.toContain("RECORD");
  });
});

/* F-25 : la semaine de SUIVI et de l'accueil — sept jours, vert pour le
   Classique, rouge pour Athlean X, moitié-moitié pour les deux ; barres
   empilées. */
describe("la semaine à l'écran", () => {
  const vendredi = new Date(2026, 11, 4);
  const log = [{ d: "2026-12-02", w: "EMOM 20" }, { d: "2026-11-24", w: "EMOM 20" }];
  const ax = [entreeAthlean("2026-11-30", "A", "UN_TOUR"), entreeAthlean("2026-12-02", "A", "BUILD"),
    entreeAthlean("2026-12-03", "B", "BUILD")];

  it("sept cases L M M J V S D, chacune à la couleur de ses séances", () => {
    const h = html(<RangeeSemaine jours={semaineEnCours(log, ax, vendredi).jours} aujourdhui={5} />);
    expect([...h.matchAll(/data-jour="\d"[^>]*>([A-Z])</g)].map((m) => m[1]).join(" ")).toBe("L M M J V S D");
    expect([...h.matchAll(/data-mode="(\w+)"/g)].map((m) => m[1]))
      .toEqual(["athlean", "rien", "deux", "athlean", "rien", "rien", "rien"]);
    expect(h).toContain("linear-gradient(90deg, " + C.lime + " 50%, " + C.rouge + " 50%)");
  });

  it("des barres empilées, rouge sur vert, et la légende", () => {
    const h = html(<BarresSemaines semaines={semainesPassees(log, ax, vendredi)} />);
    expect(h.match(/data-barre="athlean"/g)).toHaveLength(1);
    expect(h.match(/data-barre="classique"/g)).toHaveLength(2);
    expect(h).toContain("ATHLEAN X");
    expect(h).toContain("CLASSIQUE");
    expect(h).toContain("30/11");
  });
});
